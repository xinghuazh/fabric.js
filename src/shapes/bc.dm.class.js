(function (fabric) {
  'use strict';

  if (!fabric) {
    console.warn('Fabric.js is not loaded');
    return;
  }

  if (fabric.BaseDM) {
    console.warn('fabric.BaseDM is already defined');
    return;
  }

  if (typeof (bwipjs) === 'undefined' || typeof (bwipjs.toCanvas) !== 'function') {
    console.error('bwip-js library not loaded');
    return;
  }

  /** @see bwipp_datamatrix() {
    $_.dontdraw = false; //#19356
    $_.format = "unset"; //#19359 // square | rectangle
    $_.columns = 0; //#19357
    $_.rows = 0; //#19358
    $_.version = "unset"; //#19360 // 直接按照 RxC 设置
    $_.parse = false; //#19361
    $_.parsefnc = false; //#19362
    $_.c40headerlength = -1; //#19363
    $_.raw = false; //#19364
    $_.dmre = false; //#19365
   */
  const defaultOption = {
    bcid: 'datamatrix',
    text: '8123456789',
    scale: 5,

    //format: 'rectangle',
    // rows: 8,
    // columns: 18,
    //version: '8x18', // 
  };

  fabric.BaseDM = fabric.util.createClass(fabric.Image, {
    type: 'BaseDM',

    initialize: function (text, options, barcodeOptions) {
      options = options || {};
      this._barcodeText = text || '8123456789';
      this._barcodeOptions = Object.assign({}, defaultOption, barcodeOptions);
      this._barcodeOptions.text = this._barcodeText;

      this._imageElement = null;
      //this._dataURL = null;

      // 全局关闭旋转
      fabric.BaseDM.prototype.setControlsVisibility({
        tl: false,
        tr: false,
        bl: false,
        br: false,
        mtr: false,
      });

      // 基础尺寸（正方形）
      const size = options.width || 400;
      this._baseSize = size;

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

      class ImagePixelProcessor {
        /**
         * 从 Image 对象读取像素数据
         */
        static getImageData(image) {
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          canvas.width = image.width;
          canvas.height = image.height;
          ctx.drawImage(image, 0, 0);
          return ctx.getImageData(0, 0, image.width, image.height);
        }

        /**
         * 将 ImageData 转换为 Image 对象
         */
        static imageDataToImage(imageData) {
          return new Promise((resolve, reject) => {
            try {
              const canvas = document.createElement('canvas');
              const ctx = canvas.getContext('2d');
              canvas.width = imageData.width;
              canvas.height = imageData.height;
              ctx.putImageData(imageData, 0, 0);

              const img = new Image();
              img.onload = () => resolve(img);
              img.onerror = () => reject(new Error('Image 转换失败'));
              img.src = canvas.toDataURL('image/png');
            } catch (error) {
              reject(error);
            }
          });
        }

        /**
         * 同步版本：ImageData 转 DataURL
         */
        static imageDataToDataURL(imageData) {
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          canvas.width = imageData.width;
          canvas.height = imageData.height;
          ctx.putImageData(imageData, 0, 0);
          return canvas.toDataURL('image/png');
        }

        /**
         * 像素替换处理
         */
        static replacePixels(imageData, options) {
          const {
            colorTL, colorTR, colorBL, colorBR,
            threshold = 30,
            mode = 'black'
          } = options;

          const data = imageData.data;
          const width = imageData.width;
          const height = imageData.height;
          let replacedCount = 0;
          const totalPixels = width * height;

          // 解析颜色
          const cTL = this.hexToRgb(colorTL);
          const cTR = this.hexToRgb(colorTR);
          const cBL = this.hexToRgb(colorBL);
          const cBR = this.hexToRgb(colorBR);

          // 遍历像素
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const a = data[i + 3];

            if (a === 0) continue;

            let shouldReplace = false;

            switch (mode) {
              case 'black': {
                const brightness = (r + g + b) / 3;
                shouldReplace = brightness <= threshold;
                break;
              }
              case 'nonwhite': {
                const isWhite = r > 240 && g > 240 && b > 240;
                shouldReplace = !isWhite;
                break;
              }
              case 'all': {
                shouldReplace = true;
                break;
              }
            }

            if (shouldReplace) {
              const pixelIndex = i / 4;
              const x = pixelIndex % width;
              const y = Math.floor(pixelIndex / width);
              const relX = x / width;
              const relY = y / height;

              let newColor;
              if (relX < 0.5 && relY < 0.5) {
                newColor = cTL;
              } else if (relX >= 0.5 && relY < 0.5) {
                newColor = cTR;
              } else if (relX < 0.5 && relY >= 0.5) {
                newColor = cBL;
              } else {
                newColor = cBR;
              }

              data[i] = newColor.r;
              data[i + 1] = newColor.g;
              data[i + 2] = newColor.b;
              data[i + 3] = 255;
              replacedCount++;
            }
          }

          return {
            imageData: imageData,
            width: width,
            height: height,
            replacedCount: replacedCount,
            totalPixels: totalPixels,
            ratio: (replacedCount / totalPixels * 100)
          };
        }

        /**
         * 完整处理流程：Image → 处理 → Image (异步)
         */
        static process(image, options) {
          const startTime = performance.now();

          // 1. 读取像素
          const imageData = this.getImageData(image);

          // 2. 处理像素
          const result = this.replacePixels(imageData, options);

          // 3. 转回 Image
          const outputImage = this.imageDataToImage(result.imageData);

          const elapsed = performance.now() - startTime;

          return {
            image: outputImage,
            imageData: result.imageData,
            dataURL: this.imageDataToDataURL(result.imageData),
            width: result.width,
            height: result.height,
            replacedCount: result.replacedCount,
            totalPixels: result.totalPixels,
            ratio: result.ratio,
            elapsed: elapsed
          };
        }
        static process2(imageData, options) {
          const startTime = performance.now();

          // 1. 读取像素
          //const imageData = this.getImageData(image);

          // 2. 处理像素
          const result = this.replacePixels(imageData, options);

          // 3. 转回 Image
          const outputImage = this.imageDataToImage(result.imageData);

          const elapsed = performance.now() - startTime;

          return {
            image: outputImage,
            imageData: result.imageData,
            dataURL: this.imageDataToDataURL(result.imageData),
            width: result.width,
            height: result.height,
            replacedCount: result.replacedCount,
            totalPixels: result.totalPixels,
            ratio: result.ratio,
            elapsed: elapsed
          };
        }

        /**
         * 工具：hex 转 rgb
         */
        static hexToRgb(hex) {
          const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
          return result ? {
            r: parseInt(result[1], 16),
            g: parseInt(result[2], 16),
            b: parseInt(result[3], 16)
          } : { r: 0, g: 0, b: 0 };
        }
      };

      try {
        let options = Object.assign({}, this._barcodeOptions);
        options.text = this._barcodeText;

        let tempCanvas = document.createElement('canvas');
        const size = this._baseSize || 400;
        tempCanvas.width = size;
        tempCanvas.height = size;

        bwipjs.toCanvas(tempCanvas, options);
        let dataURL = tempCanvas.toDataURL('image/png');
        const ctx = tempCanvas.getContext('2d');
        const imageData = ctx.getImageData(0, 0, size, size);

        //this._dataURL = dataURL;
        if (1) {
          const colors = {
              tl: '#ff6b6b',
              tr: '#51cf66',
              bl: '#4dabf7',
              br: '#fcc419'
          };
          let threshold = 30;
          let mode = 'black';

          const result = ImagePixelProcessor.process2(imageData, {
              colorTL: colors.tl,
              colorTR: colors.tr,
              colorBL: colors.bl,
              colorBR: colors.br,
              threshold: threshold,
              mode: mode
          });
          // processedImage = result.image;
          dataURL = result.dataURL;
        }

        return new Promise(function (resolve, reject) {
          let img = new Image();
          img.onload = function () {

            self._imageElement = img;
            // 保持宽高一致
            self.width = self._baseSize;
            self.height = self._baseSize;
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
        _baseSize: this._baseSize,
      });
    },

    toJSON: function (propertiesToInclude) {
      return this.toObject(propertiesToInclude);
    }
  });

  /**
   * 从对象创建实例
   */
  fabric.BaseDM.fromObject = function (object, callback) {
    const size = object._baseSize || object.width || 400;

    const instance = new fabric.BaseDM(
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
    if (!fabric.Object._types.includes('BaseDM')) {
      fabric.Object._types.push('BaseDM');
    }
  }

  console.log('Fabric BaseDM extension - fixed square QR code');

})(typeof (fabric) !== 'undefined' ? fabric : null);