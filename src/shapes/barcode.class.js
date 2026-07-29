/**
 * Fabric.js 一维码扩展类 - 使用自定义 JsBarcode 渲染器
 * 直接继承 JsBarcode 的 drawCanvasText 方法实现文字拉伸
 */

(function (fabric) {
  'use strict';

  if (!fabric) {
    console.warn('Fabric.js is not loaded');
    return;
  }

  if (fabric.Barcode) {
    console.warn('fabric.Barcode is already defined');
    return;
  }

  // 等待 JsBarcode 和自定义渲染器加载完成
  function waitForBarcode(callback) {
    if (typeof JsBarcode !== 'undefined' && typeof JsBarcode === 'function') {
      callback();
      return;
    }

    var checkInterval = setInterval(function () {
      if (typeof JsBarcode !== 'undefined' && typeof JsBarcode === 'function') {
        clearInterval(checkInterval);
        callback();
      }
    }, 50);

    setTimeout(function () {
      clearInterval(checkInterval);
      if (typeof JsBarcode === 'undefined' || typeof JsBarcode !== 'function') {
        console.error('JsBarcode library not loaded');
      }
    }, 5000);
  }

  /**
   * 默认 Barcode 配置参数
   */
  var DEFAULT_BARCODE_OPTIONS = {
    format: 'CODE128',
    width: 2,
    height: 80,
    displayValue: true,
    font: 'monospace',
    fontSize: 20,
    fontOptions: '',
    textAlign: 'center',
    textPosition: 'bottom',
    textMargin: 0,
    background: '#ffffff',
    lineColor: '#000000',
    margin: 10,
    marginTop: undefined,
    marginBottom: undefined,
    marginLeft: undefined,
    marginRight: undefined,
    flat: false,
    valid: function () { },
    // 拉伸相关选项
    //stretchText: false,
    // textMinFontSize: 8,
    // textMaxFontSize: 30,
    // textLetterSpacing: 0,
    // textBackground: null,
    // textBackgroundPadding: 4,
    // textStrokeWidth: 0,
    // textStrokeColor: null,
    // textPaddingLeft: 0,
    // textPaddingRight: 0,
    // textVerticalAlign: 'bottom'
  };

  function mergeBarcodeOptions(options) {
    return Object.assign({}, DEFAULT_BARCODE_OPTIONS, options);
  }

  /**
   * Barcode 扩展类
   */
  fabric.Barcode = fabric.util.createClass(fabric.Image, {
    type: 'Barcode',

    initialize: function (text, options, barcodeOptions) {
      var self = this;

      if (typeof text !== 'string') {
        barcodeOptions = options;
        options = text;
        text = options && options.text ? options.text : '';
      }

      options = options || {};

      this._barcodeText = text || 'Hello World';
      this._barcodeOptions = mergeBarcodeOptions(barcodeOptions || {});
      this._fabricOptions = Object.assign({}, options);

      this._barcodeImageElement = null;
      this._generatedDataURL = null;
      this._isGenerating = false;
      this._isGenerated = false;
      this._generationPromise = null;

      var width = options.width || 400;
      var height = options.height || 120;

      this.callSuper('initialize', null, Object.assign({
        width: width,
        height: height,
        originX: 'left',
        originY: 'top',
        scaleX: 1,
        scaleY: 1
      }, options));

      if (this._barcodeText) {
        waitForBarcode(function () {
          self._generateBarcode();
        });
      }
    },

    _generateBarcode: function () {
      var self = this;

      if (this._isGenerating && this._generationPromise) {
        return this._generationPromise;
      }

      if (typeof JsBarcode === 'undefined' || typeof JsBarcode !== 'function') {
        console.error('JsBarcode library not available');
        return Promise.reject(new Error('JsBarcode library not available'));
      }

      this._isGenerating = true;

      var barcodeOptions = Object.assign({}, this._barcodeOptions);
      var width = this.width || 400;
      var height = this.height || 120;

      console.log('Generating Barcode for:', this._barcodeText);
      console.log('Barcode options:', barcodeOptions);

      var tempCanvas = document.createElement('canvas');
      tempCanvas.width = width;
      tempCanvas.height = height;

      return new Promise(function (resolve, reject) {
        try {
          // 使用自定义渲染器生成条形码
          JsBarcode(tempCanvas, self._barcodeText, barcodeOptions);

          var dataURL = tempCanvas.toDataURL('image/png');
          console.log("Barcode generation success, dataURL length:", dataURL.length);
          self._generatedDataURL = dataURL;

          self._loadImageFromDataURL(dataURL)
            .then(function (imgElement) {
              console.log("Image loaded successfully");
              self._barcodeImageElement = imgElement;
              self._isGenerated = true;
              self._isGenerating = false;

              self.set({
                width: imgElement.width || width,
                height: imgElement.height || height
              });

              if (self.canvas) {
                self.canvas.renderAll();
                self.canvas.fire('barcode:generated', {
                  target: self,
                  text: self._barcodeText,
                  options: self._barcodeOptions
                });
              }

              resolve(self);
            })
            .catch(function (err) {
              console.error('Image load error:', err);
              self._isGenerating = false;
              reject(err);
            });
        } catch (error) {
          console.error('Barcode generation failed:', error);
          self._isGenerating = false;
          self._isGenerated = false;
          reject(error);
        }
      });
    },

    _loadImageFromDataURL: function (dataURL) {
      return new Promise(function (resolve, reject) {
        var img = new Image();
        img.onload = function () {
          resolve(img);
        };
        img.onerror = function (err) {
          reject(new Error('Failed to load image from dataURL'));
        };
        img.src = dataURL;
      });
    },

    _render: function (ctx) {
      if (!this._barcodeImageElement && this._generatedDataURL) {
        var self = this;
        this._loadImageFromDataURL(this._generatedDataURL)
          .then(function (img) {
            self._barcodeImageElement = img;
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

      if (this._barcodeImageElement) {
        this._renderImage(ctx);
      }
    },

    _renderImage: function (ctx) {
      if (!this._barcodeImageElement) return;

      var w = this.width;
      var h = this.height;
      var scaleX = this.scaleX || 1;
      var scaleY = this.scaleY || 1;
      var scaledW = w * scaleX;
      var scaledH = h * scaleY;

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
          this._barcodeImageElement,
          -scaledW / 2, -scaledH / 2,
          scaledW, scaledH
        );
      } catch (e) {
        console.warn('Failed to draw image:', e);
      }

      ctx.restore();
    },

    regenerate: function (newText, newOptions) {
      if (newText !== undefined) {
        this._barcodeText = newText;
      }

      if (newOptions) {
        this._barcodeOptions = mergeBarcodeOptions(Object.assign({}, this._barcodeOptions, newOptions));
      }
      console.log("regenerate", newOptions);
      this._barcodeOptions.height = this.height - this._barcodeOptions.fontSize;

      this._isGenerated = false;
      this._barcodeImageElement = null;
      this._generatedDataURL = null;
      this._generationPromise = null;

      return this._generateBarcode();
    },

    updateOptions: function (options, autoRegenerate) {
      this._barcodeOptions = mergeBarcodeOptions(Object.assign({}, this._barcodeOptions, options));

      if (autoRegenerate !== false) {
        return this.regenerate();
      }

      return Promise.resolve(this);
    },

    getText: function () {
      return this._barcodeText;
    },

    setText: function (text) {
      return this.regenerate(text);
    },

    setImageFromDataURL: function (dataURL) {
      var self = this;
      this._generatedDataURL = dataURL;

      return this._loadImageFromDataURL(dataURL)
        .then(function (img) {
          self._barcodeImageElement = img;
          self._isGenerated = true;
          self._isGenerating = false;

          self.set({
            width: img.width,
            height: img.height
          });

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
          key.scaleX = 1;
          this.dirty = 1;
          this.updateOptions();
        }
        if (key.scaleY !== undefined) {
          this.height = this.height * key.scaleY;
          key.scaleY = 1;
          this.dirty = 1;
          this.updateOptions();
        }
      } else {
        switch (key) {
          case 'scaleX':
            this.width = this.width * value;
            this.dirty = 1;
            this.updateOptions();
            return this.callSuper('set', key, 1);
            break;

          case 'scaleY':
            this.height = this.height * value;
            this.dirty = 1;
            this.updateOptions();
            return this.callSuper('set', key, 1);
            break;

          default:
            break;
        }
      }

      return this.callSuper('set', key, value);
    },

    toObject: function (propertiesToInclude) {
      var base = this.callSuper('toObject', propertiesToInclude);

      var extra = {
        barcodeText: this._barcodeText,
        barcodeOptions: this._barcodeOptions,
        fabricOptions: this._fabricOptions,
        generatedDataURL: this._generatedDataURL,
        //subtype: 'barcode'
      };

      for (var prop in extra) {
        if (extra.hasOwnProperty(prop)) {
          base[prop] = extra[prop];
        }
      }

      return base;
    },

    toJSON: function (propertiesToInclude) {
      return this.toObject(propertiesToInclude);
    }
  });

  /**
   * 从对象创建实例
   */
  fabric.Barcode.fromObject = function (object, callback) {
    if (object.generatedDataURL) {
      var barcode = new fabric.Barcode(object.barcodeText || '', {
        left: object.left || 0,
        top: object.top || 0,
        width: object.width || 400,
        height: object.height || 120,
        scaleX: 1,
        scaleY: 1,
        angle: object.angle || 0,
        opacity: object.opacity || 1,
        originX: object.originX || 'left',
        originY: object.originY || 'top',
        selectable: object.selectable !== undefined ? object.selectable : true,
        hasControls: object.hasControls !== undefined ? object.hasControls : true,
        hasBorders: object.hasBorders !== undefined ? object.hasBorders : true
      }, object.barcodeOptions || {});

      waitForBarcode(function () {
        barcode.setImageFromDataURL(object.generatedDataURL)
          .then(function () {
            if (callback) callback(barcode);
          })
          .catch(function (err) {
            console.warn('Failed to load saved barcode image, regenerating...', err);
            barcode.regenerate().then(function () {
              if (callback) callback(barcode);
            }).catch(function () {
              if (callback) callback(barcode);
            });
          });
      });
      return;
    }

    var barcode = new fabric.Barcode(
      object.barcodeText || '',
      object.fabricOptions || object,
      object.barcodeOptions || {}
    );

    if (barcode._isGenerating) {
      barcode._generationPromise.then(function () {
        if (callback) callback(barcode);
      }).catch(function () {
        if (callback) callback(barcode);
      });
    } else {
      if (callback) callback(barcode);
    }
  };

  if (fabric && fabric.Object && fabric.Object._types) {
    fabric.Object._types.push('barcode');
  }

})(typeof fabric !== 'undefined' ? fabric : null);