/**
 * Fabric.js QRCode 扩展类 - 使用 _render 方法直接绘制
 * 支持所有 QRCode 参数配置和完整的序列化/反序列化
 */

(function (fabric) {
  'use strict';

  if (!fabric) {
    console.warn('Fabric.js is not loaded, waiting for it...');
    var checkFabric = setInterval(function () {
      if (typeof fabric !== 'undefined') {
        clearInterval(checkFabric);
        console.log('Fabric.js loaded, registering QRCode extension...');
        registerQRCode(fabric);
      }
    }, 100);

    setTimeout(function () {
      clearInterval(checkFabric);
      if (typeof fabric === 'undefined') {
        console.error('Fabric.js failed to load');
      }
    }, 10000);

    return;
  }

  if (fabric.QRCode) {
    fabric.warn('fabric.QRCode is already defined');
    return;
  }

  registerQRCode(fabric);

  function registerQRCode(fabric) {
    'use strict';

    // 等待 QRCode 加载完成
    function waitForQRCode(callback) {
      if (typeof QRCode !== 'undefined' && QRCode.toDataURL) {
        callback();
        return;
      }

      var checkInterval = setInterval(function () {
        if (typeof QRCode !== 'undefined' && QRCode.toDataURL) {
          clearInterval(checkInterval);
          callback();
        }
      }, 50);

      setTimeout(function () {
        clearInterval(checkInterval);
        if (typeof QRCode === 'undefined' || !QRCode.toDataURL) {
          console.error('QRCode library not loaded or incompatible');
          console.warn('Make sure to include: https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js');
        }
      }, 5000);
    }

    /**
     * 默认 QRCode 配置参数
     */
    var DEFAULT_QR_OPTIONS = {
      width: 256,
      height: 256,
      margin: 4,
      version: null,
      correctLevel: 'H',
      maskPattern: null,
      encodingMode: 'auto',
      colorDark: '#000000',
      colorLight: '#ffffff',
      type: 'image/png',
      quality: 1
    };

    function mergeQROptions(options) {
      return Object.assign({}, DEFAULT_QR_OPTIONS, options);
    }

    /**
     * QRCode 扩展类 - 基于 fabric.Image 但重载 _render
     */
    fabric.QRCode = fabric.util.createClass(fabric.Image, {
      type: 'QRCode',

      initialize: function (text, options, qrOptions) {
        var self = this;

        if (typeof text !== 'string') {
          qrOptions = options;
          options = text;
          text = options && options.text ? options.text : '';
        }

        options = options || {};

        this._qrText = text || 'Hello World';
        this._qrOptions = mergeQROptions(qrOptions || {});
        this._fabricOptions = Object.assign({}, options);

        this._qrImageElement = null;
        this._generatedDataURL = null;
        this._isGenerating = false;
        this._isGenerated = false;
        this._generationPromise = null;

        var width = this._qrOptions.width;
        var height = this._qrOptions.height;

        this.callSuper('initialize', null, Object.assign({
          width: width,
          height: height,
          originX: 'left',
          originY: 'top'
        }, options));

        if (this._qrText) {
          waitForQRCode(function () {
            self._generateQRCode();
          });
        }
      },

      _generateQRCode: function () {
        var self = this;

        if (this._isGenerating && this._generationPromise) {
          return this._generationPromise;
        }

        if (typeof QRCode === 'undefined' || !QRCode.toDataURL) {
          console.error('QRCode library not available');
          return Promise.reject(new Error('QRCode library not available'));
        }

        this._isGenerating = true;

        var qrOptions = Object.assign({}, this._qrOptions);
        qrOptions.width = this.width || this._qrOptions.width;
        qrOptions.height = this.height || this._qrOptions.height;

        console.log('Generating QRCode for:', this._qrText);
        console.log('QRCode options:', qrOptions);

        this._generationPromise = QRCode.toDataURL(this._qrText, qrOptions)
          .then(function (dataURL) {
            console.log("QRCode generation success, dataURL length:", dataURL.length);
            self._generatedDataURL = dataURL;
            return self._loadImageFromDataURL(dataURL);
          })
          .then(function (imgElement) {
            console.log("Image loaded successfully");
            self._qrImageElement = imgElement;
            self._isGenerated = true;
            self._isGenerating = false;

            if (self.canvas) {
              self.canvas.renderAll();
              self.canvas.fire('qrcode:generated', {
                target: self,
                text: self._qrText,
                options: self._qrOptions
              });
            }

            return self;
          })
          .catch(function (err) {
            console.error('QRCode generation failed:', err);
            self._isGenerating = false;
            self._isGenerated = false;
            self._qrImageElement = null;

            if (self.canvas) {
              self.canvas.fire('qrcode:error', {
                target: self,
                error: err,
                text: self._qrText
              });
            }

            throw err;
          });

        return this._generationPromise;
      },

      _loadImageFromDataURL: function (dataURL) {
        return new Promise(function (resolve, reject) {
          var img = new Image();
          img.onload = function () {
            console.log('Image onload triggered, size:', img.width, 'x', img.height);
            resolve(img);
          };
          img.onerror = function (err) {
            console.error('Image load error:', err);
            reject(new Error('Failed to load image from dataURL'));
          };
          img.src = dataURL;
        });
      },

      _render: function (ctx) {
        if (!this._qrImageElement && this._generatedDataURL) {
          var self = this;
          this._loadImageFromDataURL(this._generatedDataURL)
            .then(function (img) {
              self._qrImageElement = img;
              self._renderImage(ctx);
              if (self.canvas) {
                self.canvas.renderAll();
              }
            })
            .catch(function (err) {
              console.error('Failed to reload image:', err);
            });
          return;
        }

        if (this._qrImageElement) {
          this._renderImage(ctx);
        }
      },

      _renderImage: function (ctx) {
        if (!this._qrImageElement) return;

        var w = this.width;
        var h = this.height;
        var x = -w / 2;
        var y = -h / 2;

        var scaleX = this.scaleX || 1;
        var scaleY = this.scaleY || 1;
        var scaledW = w * scaleX;
        var scaledH = h * scaleY;
        var scaledX = x * scaleX;
        var scaledY = y * scaleY;

        ctx.save();

        ctx.transform(
          this.cosAngle * scaleX, this.sinAngle * scaleX,
          -this.sinAngle * scaleY, this.cosAngle * scaleY,
          this.left, this.top
        );

        if (this.opacity !== undefined && this.opacity !== 1) {
          ctx.globalAlpha = this.opacity;
        }

        try {
          ctx.drawImage(
            this._qrImageElement,
            scaledX, scaledY,
            scaledW, scaledH
          );
        } catch (e) {
          console.warn('Failed to draw image:', e);
        }

        ctx.restore();
      },

      regenerate: function (newText, newOptions) {
        if (newText !== undefined) {
          this._qrText = newText;
        }

        if (newOptions) {
          this._qrOptions = mergeQROptions(Object.assign({}, this._qrOptions, newOptions));
        }

        if (this._qrOptions.width !== this.width) {
          this.set('width', this._qrOptions.width);
        }
        if (this._qrOptions.height !== this.height) {
          this.set('height', this._qrOptions.height);
        }

        this._isGenerated = false;
        this._qrImageElement = null;
        this._generatedDataURL = null;
        this._generationPromise = null;

        return this._generateQRCode();
      },

      updateOptions: function (options, autoRegenerate) {
        this._qrOptions = mergeQROptions(Object.assign({}, this._qrOptions, options));

        if (autoRegenerate !== false) {
          return this.regenerate();
        }

        return Promise.resolve(this);
      },

      getText: function () {
        return this._qrText;
      },

      setText: function (text) {
        return this.regenerate(text);
      },

      getQROptions: function () {
        return Object.assign({}, this._qrOptions);
      },

      setImageFromDataURL: function (dataURL) {
        var self = this;
        this._generatedDataURL = dataURL;

        return this._loadImageFromDataURL(dataURL)
          .then(function (img) {
            self._qrImageElement = img;
            self._isGenerated = true;
            self._isGenerating = false;

            if (self.canvas) {
              self.canvas.renderAll();
            }

            return self;
          })
          .catch(function (err) {
            console.error('Failed to set image from dataURL:', err);
            throw err;
          });
      },

      set: function (key, value) {
        if (typeof key === 'object') {
          if (key.scaleX !== undefined) {
            this.width = this.width * key.scaleX;
            this.height = this.width;
            key.scaleX = 1;
          }
          if (key.scaleY !== undefined) {
            this.height = this.height * key.scaleY;
            this.width = this.height;
            key.scaleY = 1;
          }
        } else {
          switch (key) {
            case 'scaleX':
              this.width = this.width * value;
              this.height = this.width;
              return this.callSuper('set', key, 1);
              break;

            case 'scaleY':
              this.height = this.height * value;
              this.width = this.height;
              return this.callSuper('set', key, 1);
              break;

            default:
              break;
          }
        }

        return this.callSuper('set', key, value);
      },

      /**
       * 序列化为对象 - 修复版本
       */
      toObject: function (propertiesToInclude) {
        // 调用父类的 toObject，获取基础属性
        var base = this.callSuper('toObject', propertiesToInclude);

        // 扩展额外的属性
        var extra = {
          qrText: this._qrText,
          qrOptions: this._qrOptions,
          //fabricOptions: this._fabricOptions,
          //generatedDataURL: this._generatedDataURL,
          //subtype: 'qrcode'
        };

        // 合并对象
        for (var prop in extra) {
          if (extra.hasOwnProperty(prop)) {
            base[prop] = extra[prop];
          }
        }

        return base;
      },

      /**
       * 序列化为 JSON
       */
      toJSON: function (propertiesToInclude) {
        return this.toObject(propertiesToInclude);
      },
    });

    /**
     * 从对象创建实例 - 注册到 fabric 的反序列化系统
     */
    fabric.QRCode.fromObject = function (object, callback) {
      // 没有 DataURL，重新生成
      var qrcode = new fabric.QRCode(
        object.qrText || '',
        object,
        object.qrOptions || {}
      );

      if (qrcode._isGenerating) {
        qrcode._generationPromise.then(function () {
          if (callback) callback(qrcode);
        }).catch(function () {
          if (callback) callback(qrcode);
        });
      } else {
        if (callback) callback(qrcode);
      }
    };

    // 注册到 fabric 的已知类型列表，以便反序列化时识别
    if (fabric && fabric.Object && fabric.Object._types) {
      fabric.Object._types.push('qrcode');
    }

  }

})(typeof fabric !== 'undefined' ? fabric : null);