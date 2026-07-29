(function (fabric) {
  'use strict';

  if (!fabric) {
    console.warn('Fabric.js is not loaded');
    return;
  }

  if (fabric.Barcode2) {
    console.warn('fabric.Barcode2 is already defined');
    return;
  }

  // 等待 bwip-js 加载完成
  function waitForBarcode(callback) {
    if (typeof bwipjs !== 'undefined' && typeof bwipjs.toCanvas === 'function') {
      callback();
      return;
    }

    var checkInterval = setInterval(function () {
      if (typeof bwipjs !== 'undefined' && typeof bwipjs.toCanvas === 'function') {
        clearInterval(checkInterval);
        callback();
      }
    }, 50);

    setTimeout(function () {
      clearInterval(checkInterval);
      if (typeof bwipjs === 'undefined' || typeof bwipjs.toCanvas !== 'function') {
        console.error('bwip-js library not loaded');
      }
    }, 500);
  }

  /**
   * 默认 Barcode2 配置参数 (bwip-js 格式)
   */
  var DEFAULT_BARCODE_OPTIONS = {
    // 条码类型
    bcid: 'code128',          // code128, datamatrix, qrcode, pdf417, ean13, etc.
    text: '', // 条码内容
    scale: 1, // 缩放倍数
    includetext: true, // 是否显示可读文本
    
    textfont: 'Courier', // 文本字体
    textsize: 10, // 文本大小 (磅值)
    textcolor: '#000000', // 文本颜色
    backgroundcolor: '#FFFFFF', // 背景颜色
    barcolor: '#000000', // 条码颜色
    padding: 0, // 左右空白边距 (模块数)

    // width: 0, // 宽度/高度限制 (仅对某些码制有效)
    // height: 0,

    // Data Matrix 特定选项
    steps: 2, 
    
    // QR Code 特定选项
    // version: -1, // -1 表示自动选择 - 已移除，避免 bwip-js 报错
    ecilevel: 'M', // L, M, Q, H
    
    // PDF417 特定选项
    columns: 0,
    rows: 0,
    
    // 是否启用新编码器 (仅 Code128)
    newencoder: true,
    
    // 是否启用 GS1 模式
    gs1: false,
    
    // 是否启用解析
    parse: false,
    
    // 是否解析 FNC1
    parsefnc: false,
    
    // 原始二进制数据模式 (仅对 @adaptyvbio/bwip-js 有效)
    bytes: null
  };

  function mergeBarcodeOptions(options) {
    return Object.assign({}, DEFAULT_BARCODE_OPTIONS, options);
  }

  /**
   * Barcode2 扩展类 (基于 bwip-js)
   */
  fabric.Barcode2 = fabric.util.createClass(fabric.Image, {
    type: 'Barcode2',

    initialize: function (text, options, barcodeOptions) {
      var self = this;

      // 参数重载处理
      if (typeof text !== 'string') {
        barcodeOptions = options;
        options = text;
        text = options && options.text ? options.text : '';
      }

      options = options || {};

      this._barcodeText = text || '8123456789';
      this._barcodeOptions = mergeBarcodeOptions(barcodeOptions || {});
      this._barcodeOptions.text = this._barcodeText;
      
      // 移除可能导致 bwip-js 报错的 version: -1
      if (this._barcodeOptions.version === -1) {
        delete this._barcodeOptions.version;
      }
      
      this._fabricOptions = Object.assign({}, options);

      this._barcodeImageElement = null;
      this._generatedDataURL = null;
      this._isGenerating = false;
      this._isGenerated = false;
      this._generationPromise = null;
      this._tempCanvas = null;
      
      // 保存 resolve/reject 引用，用于手动控制 Promise
      this._generationResolve = null;
      this._generationReject = null;

      // 默认尺寸
      var width = options.width || 400;
      var height = options.height || 120;

      // 调用父类构造函数
      this.callSuper('initialize', null, Object.assign({
        width: width,
        height: height,
        originX: 'left',
        originY: 'top',
        scaleX: 1,
        scaleY: 1
      }, options));

      // 如果文本非空，生成条码
      if (this._barcodeText) {
        waitForBarcode(function () {
          self._generateBarcode();
        });
      }
    },

    /**
     * 等待生成完成的安全方法
     */
    waitForGeneration: function () {
      // 如果已经生成完成且有图片，直接返回 resolved Promise
      if (this._isGenerated && this._barcodeImageElement) {
        return Promise.resolve(this);
      }
      
      // 如果正在生成且有 Promise，返回该 Promise
      if (this._generationPromise) {
        return this._generationPromise;
      }
      
      // 如果还没开始生成，手动触发
      if (!this._isGenerating) {
        return this._generateBarcode();
      }
      
      // 默认返回一个 resolved Promise
      return Promise.resolve(this);
    },

    /**
     * 生成条码 (使用 bwip-js)
     */
    _generateBarcode: function () {
      var self = this;

      // 如果正在生成且有 Promise，返回已有的 Promise
      if (this._isGenerating && this._generationPromise) {
        return this._generationPromise;
      }

      // 如果已经生成完成，返回 resolved Promise
      if (this._isGenerated && this._barcodeImageElement) {
        return Promise.resolve(this);
      }

      if (typeof bwipjs === 'undefined' || typeof bwipjs.toCanvas !== 'function') {
        console.error('bwip-js library not available');
        var err = new Error('bwip-js library not available');
        this._isGenerating = false;
        return Promise.reject(err);
      }

      this._isGenerating = true;

      // 创建 Promise 并保存 resolve/reject 引用
      this._generationPromise = new Promise(function (resolve, reject) {
        self._generationResolve = resolve;
        self._generationReject = reject;
      });

      var options = Object.assign({}, this._barcodeOptions);
      options.text = this._barcodeText;

      // 确保 version 不会导致错误
      if (options.version === -1) {
        delete options.version;
      }

      // 计算条码尺寸
      var scale = options.scale || 1;
      var estimatedWidth = (this._barcodeText.length * 8 * scale) + 100;
      var estimatedHeight = 80 * scale;
      
      var width = this.width || Math.max(estimatedWidth, 200);
      var height = this.height || Math.max(estimatedHeight, 80);

      console.log('Generating Barcode2 with bwip-js:', this._barcodeText);
      console.log('Barcode2 options:', options);

      // 创建临时 canvas
      var tempCanvas = document.createElement('canvas');
      tempCanvas.width = width;
      tempCanvas.height = height;
      this._tempCanvas = tempCanvas;

      try {
        // 使用 bwip-js 生成条码
        bwipjs.toCanvas(tempCanvas, options);

        var dataURL = tempCanvas.toDataURL('image/png');
        console.log("Barcode2 generation success, dataURL length:", dataURL.length);
        this._generatedDataURL = dataURL;

        this._loadImageFromDataURL(dataURL)
          .then(function (imgElement) {
            console.log("Image loaded successfully");
            self._barcodeImageElement = imgElement;
            self._isGenerated = true;
            self._isGenerating = false;

            // 更新对象的实际尺寸
            var actualWidth = imgElement.width || width;
            var actualHeight = imgElement.height || height;
            
            self.set({
              width: actualWidth,
              height: actualHeight
            });

            if (self.canvas) {
              self.canvas.renderAll();
              self.canvas.fire('barcode2:generated', {
                target: self,
                text: self._barcodeText,
                options: self._barcodeOptions
              });
            }

            // 触发 Promise resolve
            if (self._generationResolve) {
              self._generationResolve(self);
              self._generationResolve = null;
              self._generationReject = null;
            }
          })
          .catch(function (err) {
            console.error('Image load error:', err);
            self._isGenerating = false;
            // 触发 Promise reject
            if (self._generationReject) {
              self._generationReject(err);
              self._generationResolve = null;
              self._generationReject = null;
            }
          });
      } catch (error) {
        console.error('Barcode2 generation failed:', error);
        this._isGenerating = false;
        this._isGenerated = false;
        // 触发 Promise reject
        if (this._generationReject) {
          this._generationReject(error);
          this._generationResolve = null;
          this._generationReject = null;
        }
      }

      return this._generationPromise;
    },

    /**
     * 从 DataURL 加载图片
     */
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

    /**
     * 渲染条码
     */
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

    /**
     * 渲染条码图片
     */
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

    /**
     * 重新生成条码
     */
    regenerate: function (newText, newOptions) {
      if (newText !== undefined) {
        this._barcodeText = newText;
        this._barcodeOptions.text = newText;
      }

      if (newOptions) {
        this._barcodeOptions = mergeBarcodeOptions(Object.assign({}, this._barcodeOptions, newOptions));
        this._barcodeOptions.text = this._barcodeText;
        if (this._barcodeOptions.version === -1) {
          delete this._barcodeOptions.version;
        }
      }

      console.log("regenerate", this._barcodeOptions);
      
      this._isGenerated = false;
      this._barcodeImageElement = null;
      this._generatedDataURL = null;
      this._generationPromise = null;
      this._generationResolve = null;
      this._generationReject = null;
      this._tempCanvas = null;

      return this._generateBarcode();
    },

    /**
     * 更新条码选项
     */
    updateOptions: function (options, autoRegenerate) {
      this._barcodeOptions = mergeBarcodeOptions(Object.assign({}, this._barcodeOptions, options));
      this._barcodeOptions.text = this._barcodeText;
      if (this._barcodeOptions.version === -1) {
        delete this._barcodeOptions.version;
      }

      if (autoRegenerate !== false) {
        return this.regenerate();
      }

      return Promise.resolve(this);
    },

    /**
     * 获取条码文本
     */
    getText: function () {
      return this._barcodeText;
    },

    /**
     * 设置条码文本
     */
    setText: function (text) {
      return this.regenerate(text);
    },

    /**
     * 从 DataURL 设置图片
     */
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

    /**
     * 重写 set 方法以支持缩放时重新生成
     */
    setxx: function (key, value) {
      if (typeof key === 'object') {
        if (key.scaleX !== undefined) {
          this.width = this.width * key.scaleX;
          key.scaleX = 1;
          this.dirty = 1;
          this.updateOptions({ scale: Math.round(this.width / 100) });
        }
        if (key.scaleY !== undefined) {
          this.height = this.height * key.scaleY;
          key.scaleY = 1;
          this.dirty = 1;
        }
      } else {
        switch (key) {
          case 'scaleX':
            this.width = this.width * value;
            this.dirty = 1;
            this.updateOptions({ scale: Math.round(this.width / 100) });
            return this.callSuper('set', key, 1);

          case 'scaleY':
            this.height = this.height * value;
            this.dirty = 1;
            return this.callSuper('set', key, 1);

          default:
            break;
        }
      }

      return this.callSuper('set', key, value);
    },

    /**
     * 序列化为对象
     */
    toObject: function (propertiesToInclude) {
      var base = this.callSuper('toObject', propertiesToInclude);

      var extra = {
        barcodeText: this._barcodeText,
        barcodeOptions: this._barcodeOptions,
        //fabricOptions: this._fabricOptions,
        // generatedDataURL: this._generatedDataURL, // 注释掉，避免 JSON 过大
        //subtype: 'barcode2'
      };

      for (var prop in extra) {
        if (extra.hasOwnProperty(prop)) {
          base[prop] = extra[prop];
        }
      }

      return base;
    },

    /**
     * 转换为 JSON
     */
    toJSON: function (propertiesToInclude) {
      return this.toObject(propertiesToInclude);
    }
  });

  /**
   * 从对象创建实例 (修复版)
   */
  fabric.Barcode2.fromObject = function (object, callback) {
    // 创建新实例
    var barcode2 = new fabric.Barcode2(
      object.barcodeText || '8123456789',
      object,
      object.barcodeOptions || {}
    );

    // 使用 waitForGeneration 方法安全地等待生成完成
    barcode2.waitForGeneration()
      .then(function () {
        if (callback) callback(barcode2);
      })
      .catch(function (err) {
        console.warn('Barcode generation failed during fromObject:', err);
        // 即使失败也返回实例
        if (callback) callback(barcode2);
      });
  };

  // 注册到 fabric 对象类型
  if (fabric && fabric.Object && fabric.Object._types) {
    if (!fabric.Object._types.includes('barcode2')) {
      fabric.Object._types.push('barcode2');
    }
  }

  console.log('Fabric Barcode2 extension registered successfully (using bwip-js)');

})(typeof fabric !== 'undefined' ? fabric : null);