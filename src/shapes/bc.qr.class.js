(function (fabric) {
  'use strict';

  if (!fabric) {
    console.warn('Fabric.js is not loaded');
    return;
  }

  if (fabric.BaseQR) {
    console.warn('fabric.BaseQR is already defined');
    return;
  }

  if (typeof (bwipjs) === 'undefined' || typeof (bwipjs.toCanvas) !== 'function') {
    console.error('bwip-js library not loaded');
    return;
  }

  /** @see bwipp_qrcode() {
    $_.dontdraw = false; //#20509
    $_.format = "unset"; //#20510
    $_.version = "unset"; //#20511
    $_.eclevel = "unset"; //#20512
    $_.fixedeclevel = false; //#20513
    $_.parse = false; //#20514
    $_.parsefnc = false; //#20515
    $_.mask = -1; //#20516
    $_.suppresskanjimode = true; //#20517
   */
  const defaultOption = {
    bcid: 'qrcode',
    text: '8123456789',
    scale: 2,

    eclevel: 'M',
  };

  fabric.BaseQR = fabric.util.createClass(fabric.Image, {
    type: 'BaseQR',

    initialize: function (text, options, barcodeOptions) {
      options = options || {};
      this._barcodeText = text || '8123456789';
      this._barcodeOptions = Object.assign({}, defaultOption, barcodeOptions);
      this._barcodeOptions.text = this._barcodeText;

      this._imageElement = null;
      //this._dataURL = null;

      // 全局关闭旋转
      fabric.BaseQR.prototype.setControlsVisibility({
        tl: false,
        tr: false,
        bl: false,
        br: false,
        mtr: false,
      });

      // 基础尺寸（正方形）
      const size = options.width || 800;
      //this._baseSize = size;

      // 父类初始化
      this.callSuper('initialize', null, Object.assign({
        width: size,
        height: size,
        originX: 'left',
        originY: 'top',
        scaleX: 1,
        scaleY: 1
      }, options));

      // 生成条码
      if (this._barcodeText) {
        this._generateBarcode();
      }
    },

    /**
     * 生成条码
     */
    _generateBarcode: function () {
      const self = this;

      if (this._imageElement) {
        return Promise.resolve(this);
      }

      try {
        let options = Object.assign({}, this._barcodeOptions);
        options.text = this._barcodeText;

        let tempCanvas = document.createElement('canvas');
        const size = 800;
        tempCanvas.width = size;
        tempCanvas.height = size;

        bwipjs.toCanvas(tempCanvas, options);
        let dataURL = tempCanvas.toDataURL('image/png');
        const ctx = tempCanvas.getContext('2d');
        const imageData = ctx.getImageData(0, 0, tempCanvas.width, tempCanvas.height);

        //this._dataURL = dataURL;
        if (1) {
          const colors = {
            tl: '#ff00ff',
            tr: '#00ffff',
            bl: '#0000ff',
            br: '#000000'
          };
          let threshold = 30;
          let mode = 'black';

          // TODO 注册为回调形式
          const result = imageFormat.process2(imageData, {
            colorTL: colors.tl,
            colorTR: colors.tr,
            colorBL: colors.bl,
            colorBR: colors.br,
            threshold: threshold,
            mode: mode
          }, "fabric.BaseDM._generateBarcode");
          // processedImage = result.image;
          dataURL = result.dataURL;
        }

        return new Promise(function (resolve, reject) {
          let img = new Image();
          img.onload = function () {
            self._imageElement = img;
            self.width = tempCanvas.width;
            self.height = tempCanvas.height;
            self.scaleX = 1;
            self.scaleY = 1;

            if (self.canvas) {
              self.canvas.renderAll();
            }
            resolve(self);
          };
          img.onerror = function () {
            reject(new Error('Failed to load image'));
          };
          img.src = dataURL;
        });
      } catch (error) {
        console.error('Barcode generation failed:', error);
        return Promise.reject(error);
      }
    },

    /**
     * 渲染
     */
    _render: function (ctx) {
      // if (!this._imageElement && this._dataURL) {
      //   this._loadImage().catch(function () { });
      //   return;
      // }

      if (!this._imageElement) return;

      const w = this.width;
      const h = this.height;
      const scaleX = this.scaleX || 1;
      const scaleY = this.scaleY || 1;
      const scaledW = w * scaleX;
      const scaledH = h * scaleY;

      ctx.save();
      ctx.transform(
        this.cosAngle * scaleX, this.sinAngle * scaleX,
        -this.sinAngle * scaleY, this.cosAngle * scaleY,
        this.left, this.top
      );

      if (this.opacity !== undefined && this.opacity !== 1) {
        ctx.globalAlpha = this.opacity;
      }

      ctx.drawImage(
        this._imageElement,
        -scaledW / 2, -scaledH / 2,
        scaledW, scaledH
      );

      ctx.restore();
    },

    // /**
    //  * 加载图片
    //  */
    // _loadImage: function () {
    //   const self = this;
    //   if (!this._dataURL) return Promise.reject(new Error('No data URL'));

    //   return new Promise(function (resolve, reject) {
    //     const img = new Image();
    //     img.onload = function () {
    //       self._imageElement = img;
    //       resolve(self);
    //     };
    //     img.onerror = function () {
    //       reject(new Error('Failed to load image'));
    //     };
    //     img.src = self._dataURL;
    //   });
    // },

    /**
     * 重新生成条码
     */
    regenerate: function () {
      this._imageElement = null;
      //this._dataURL = null;
      return this._generateBarcode();
    },

    /**
     * 更新选项
     */
    updateOptions: function (options, autoRegenerate) {
      this._barcodeOptions = Object.assign({}, this._barcodeOptions, options);
      this._barcodeOptions.text = this._barcodeText;

      if (autoRegenerate !== false) {
        return this.regenerate();
      }
      return Promise.resolve(this);
    },

    /**
     * 重写 set 方法 - 处理缩放和尺寸变化
     */
    set: function (key, value) {
      // 处理对象形式的设置
      if (typeof (key) === 'object') {
        const result = this.callSuper('set', value);
        return result;
      }

      // 处理单个属性
      switch (key) {
        case 'scaleX':
        case 'scaleY':
          const fv = parseFloat(value);
          this.scaleX = 1.0;
          this.scaleY = 1.0;
          if (key === 'scaleX') {
            this.width = this.height = this.width * fv;
          } else {
            this.width = this.height = this.height * fv;
          }

          if (this.canvas) {
            this.canvas.renderAll();
          }
          return this;

        case 'width':
        case 'height':
          if (key === 'width') {
            this.height = this.width;
          } else {
            this.width = this.height;
          }
          // 重新生成
          this._imageElement = null;
          //this._dataURL = null;
          setTimeout(() => {
            this._generateBarcode().catch(() => { });
          }, 0);
          return this;

        default:
          return this.callSuper('set', key, value);
      }
    },

    /**
     * 获取缩放后的实际尺寸
     */
    getScaledSize: function () {
      const scale = this.scaleX || 1;
      return {
        width: this.width * scale,
        height: this.height * scale
      };
    },

    /**
     * 设置缩放（保持正方形）
     */
    setScale: function (scale) {
      return this.set({
        scaleX: scale,
        scaleY: scale
      });
    },

    /**
     * 序列化
     */
    toObject: function (propertiesToInclude) {
      const base = this.callSuper('toObject', propertiesToInclude);
      const scaled = this.getScaledSize();

      return Object.assign(base, {
        barcodeText: this._barcodeText,
        barcodeOptions: this._barcodeOptions,
        //_baseSize: this._baseSize,
      });
    },

    toJSON: function (propertiesToInclude) {
      return this.toObject(propertiesToInclude);
    }
  });

  /**
   * 从对象创建实例
   */
  fabric.BaseQR.fromObject = function (object, callback) {
    const size = object.width || 400;

    const instance = new fabric.BaseQR(
      object.barcodeText || '8123456789',
      Object.assign({}, object, {
        width: size,
        height: size,
        scaleX: 1,
        scaleY: 1
      }),
      object.barcodeOptions || {}
    );

    if (instance._generateBarcode) {
      instance._generateBarcode()
        .then(function () {
          if (callback) callback(instance);
        })
        .catch(function () {
          if (callback) callback(instance);
        });
    } else {
      if (callback) callback(instance);
    }
  };

  // 注册类型
  if (fabric && fabric.Object && fabric.Object._types) {
    if (!fabric.Object._types.includes('BaseQR')) {
      fabric.Object._types.push('BaseQR');
    }
  }

  console.log('Fabric BaseQR extension - fixed square QR code');

})(typeof (fabric) !== 'undefined' ? fabric : null);