(function (fabric) {
  'use strict';

  if (!fabric) {
    console.warn('Fabric.js is not loaded');
    return;
  }
  if (fabric.Esc13) {
    console.warn('fabric.Esc13 is already defined');
    return;
  }
  if (typeof (bwipjs) === 'undefined' || typeof (bwipjs.toCanvas) !== 'function') {
    console.error('bwip-js library not loaded');
    return;
  }

  const defaultOption = {
    bcid: 'code128',
    text: '8123456789',
    scale: 1,
    height: 8,

    includetext: 0,
    textsize: 16,
    textxoffset: 10,
    textyoffset: 10,
    textfont: "sans-serif",
    textalign: "justify",

    text2: "DEMO-L",
    text2font: "Verdana",
    text2size: 14,
    text2xoffset: 2,
    text2yoffset: 2,

    text3: "DEMO-R",
    text3font: "Georgia",
    text3size: 14,
  };

  fabric.Esc13 = fabric.util.createClass(fabric.Image, {
    type: 'Esc13',

    initialize: function (text, options, barcodeOptions) {
      options = options || {};
      this._barcodeText = text || '8123456789';
      this._barcodeOptions = Object.assign({}, defaultOption, barcodeOptions);
      this._barcodeOptions.text = this._barcodeText;

      this._imageElement = null;
      this._orginWidth = 1;
      this._orginHeight = 1;
      this._isRegenerating = false;

      const size = options.width || 600;
      this.callSuper('initialize', null, Object.assign({
        width: size,
        height: size * 0.6,  // 自动计算高度
        originX: 'left',
        originY: 'top',
        scaleX: 1,
        scaleY: 1,
      }, options));

      if (this._barcodeText) {
        this._generateBarcode();
      }
    },

    _generateBarcode: function () {
      const self = this;
      if (this._imageElement && !this._isRegenerating) {
        return Promise.resolve(this);
      }

      this._isRegenerating = true;

      try {
        const t0 = performance.now();
        let options = Object.assign({}, this._barcodeOptions);
        options.text = this._barcodeText;

        // 计算条码区域高度（总高度 - 文字区域高度）
        const textTotalHeight = options.textsize +
          (options.textyoffset || 0) + 
          Math.max(options.text2size || 14, options.text3size || 14) + 
          (options.text2yoffset || 0);
        const barcodeHeight = Math.max(this.height - textTotalHeight, 80);

        // 第一步：生成临时条码获取原始宽度
        let tempCanvas = document.createElement('canvas');
        tempCanvas.width = 600;
        tempCanvas.height = barcodeHeight;

        options.scale = 1;
        options.includetext = 0;
        bwipjs.toCanvas(tempCanvas, options);

        // 第二步：根据目标宽度缩放
        const scaleFactor = this.width / tempCanvas.width;
        options.scale = Math.max(scaleFactor, 1);

        tempCanvas.width = this.width;
        tempCanvas.height = barcodeHeight;
        bwipjs.toCanvas(tempCanvas, options);

        console.log(`_generateBarcode elapsed: ${(performance.now() - t0).toFixed(2)}ms`);

        return new Promise(function (resolve, reject) {
          let img = new Image();
          img.onload = function () {
            self._imageElement = img;
            self._orginWidth = tempCanvas.width;
            self._orginHeight = tempCanvas.height;

            self.width = tempCanvas.width;
            self.height = tempCanvas.height;
            self.scaleX = 1;
            self.scaleY = 1;
            self._isRegenerating = false;

            if (self.canvas) {
              self.canvas.renderAll();
            }
            resolve(self);
          };
          img.onerror = function () {
            self._isRegenerating = false;
            reject(new Error('Failed to load image'));
          };
          img.src = tempCanvas.toDataURL('image/png');
        });
      } catch (error) {
        this._isRegenerating = false;
        console.error('Barcode generation failed:', error);
        return Promise.reject(error);
      }
    },

    /**
     * 重写 _render - 绘制条码 + 三层文字
     */
    _render: function (ctx) {
      let options = Object.assign({}, this._barcodeOptions);

      if (!this._imageElement) {
        // 占位显示
        ctx.save();
        ctx.fillStyle = '#f0f0f0';
        ctx.fillRect(-this.width / 2, -this.height / 2, this.width, this.height);
        ctx.fillStyle = '#999';
        ctx.font = '16px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⏳ 生成中...', 0, 0);
        ctx.restore();
        return;
      }

      const w = this.width;
      const h = this.height;
      const scaleX = this.scaleX || 1;
      const scaleY = this.scaleY || 1;
      const totalW = w * scaleX;
      const totalH = h * scaleY;

      // 计算各区域高度
      const text1Height = options.textsize || 16;
      const text2Height = options.text2size || 14;
      const text3Height = options.text3size || 14;
      const maxTextHeight = Math.max(text2Height, text3Height);
      const textTotalHeight = text1Height + 
        (options.textyoffset || 0) + 
        maxTextHeight + 
        (options.text2yoffset || 0); // 10px 间距

      const barH = totalH - textTotalHeight;
      const barW = totalW;

      ctx.save();

      if (this.opacity !== undefined && this.opacity !== 1) {
        ctx.globalAlpha = this.opacity;
      }

      // ---- 1. 绘制条码 ----
      ctx.drawImage(
        this._imageElement,
        -barW / 2,
        -totalH / 2,
        barW,
        barH
      );

      // ---- 2. 绘制文字 ----
      this._drawText(ctx, totalW, totalH, barH, text1Height, maxTextHeight);

      ctx.restore();
    },

    /**
     * 绘制三层文字
     */
    _drawText: function (ctx, totalW, totalH, barH, text1Height, maxTextHeight) {
      let options = Object.assign({}, this._barcodeOptions);

      const align = options.textalign || 'center';
      const color = options.barcodeColor || '#000000';

      // 文字区域的起始Y坐标（从条码底部开始）
      const textStartY = barH - totalH / 2 + 
        (options.textyoffset || 0);

      // ============================================================
      // 文字1：条码内容（居中/两端对齐）
      // ============================================================
      const text1 = options.text || '';
      ctx.save();

      ctx.font = `bold ${text1Height}px Arial, sans-serif`;
      ctx.fillStyle = color;
      ctx.textBaseline = 'top';

      const text1Y = textStartY;

      if (align === 'justify' && text1.length > 1) {
        // 两端对齐
        const availableWidth = totalW - 
          (options.textxoffset || 0) * 2;
        const totalTextWidth = ctx.measureText(text1).width;

        if (totalTextWidth <= availableWidth && text1.length > 1) {
          const spacing = (availableWidth - totalTextWidth) / (text1.length - 1);
          let x = -availableWidth / 2;
          ctx.textAlign = 'left';

          for (let i = 0; i < text1.length; i++) {
            const char = text1[i];
            const charWidth = ctx.measureText(char).width;
            ctx.fillText(char, x, text1Y);
            x += charWidth + spacing;
          }
        } else {
          // 宽度不足时退化为居中对齐
          ctx.textAlign = 'center';
          ctx.fillText(text1, 0, text1Y);
        }
      } else {
        // 居中对齐
        ctx.textAlign = 'center';
        ctx.fillText(text1, 0, text1Y);
      }

      ctx.restore();

      // ============================================================
      // 文字2：左下（左对齐）
      // ============================================================
      const text2 = options.text2 || '';
      if (text2) {
        ctx.save();

        const fontSize2 = options.text2size || 14;
        const font2Family = options.text2font || 'Verdana';
        ctx.font = `${fontSize2}px "${font2Family}", sans-serif`;
        ctx.fillStyle = color;
        ctx.textBaseline = 'top';
        ctx.textAlign = 'left';

        const text2Y = textStartY + text1Height + 
          (options.text2yoffset || 0);
        const text2X = -totalW / 2 + 
          (options.text2xoffset || 0);

        ctx.fillText(text2, text2X, text2Y);

        ctx.restore();
      }

      // ============================================================
      // 文字3：右下（右对齐）
      // ============================================================
      const text3 = options.text3 || '';
      if (text3) {
        ctx.save();

        const fontSize3 = options.text3size || 14;
        const font3Family = options.text3font || 'Georgia';
        ctx.font = `${fontSize3}px "${font3Family}", sans-serif`;
        ctx.fillStyle = color;
        ctx.textBaseline = 'top';
        ctx.textAlign = 'right';

        const text3Y = textStartY + text1Height + 
          (options.text2yoffset || 0);
        const text3X = totalW / 2 - 
          (options.text2xoffset || 0)

        ctx.fillText(text3, text3X, text3Y);

        ctx.restore();
      }
    },

    /**
     * 重新生成条码
     */
    regenerate: function () {
      this._imageElement = null;
      return this._generateBarcode();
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
          if (!this.width || !this.height) {
            break;
          }
          if (key === 'scaleX') {
            this.width = this.width * fv;
            //this.height = this.width * this._orginHeight / this._orginWidth;
          } else {
            this.height = this.height * fv;
            //this.width = this.height * this._orginWidth / this._orginHeight;
          }

          if (this.canvas) {
            this.canvas.renderAll();
          }
          return this;

        case 'width':
        case 'height':
          if (!this.width || !this.height) {
            break;
          }

          if (key === 'width') {
            //this.height = this.width * this._orginHeight / this._orginWidth;
          } else {
            //this.width = this.height * this._orginWidth / this._orginHeight;
          }
          // 重新生成
          this._imageElement = null;
          
          setTimeout(() => {
            this._generateBarcode().catch(() => { });
          }, 0);
          return this;

        default:
          return this.callSuper('set', key, value);
      }
    },

    /**
     * 更新选项
     */
    updateOptions: function (options, autoRegenerate) {
      this._barcodeOptions = Object.assign({}, this._barcodeOptions, options);

      // 同步更新 _barcodeText
      if (options.text !== undefined) {
        this._barcodeText = options.text;
      }

      if (autoRegenerate !== false) {
        return this.regenerate();
      }
      return Promise.resolve(this);
    },

    toObject: function (propertiesToInclude) {
      const base = this.callSuper('toObject', propertiesToInclude);
      return Object.assign(base, {
        barcodeText: this._barcodeText,
        barcodeOptions: this._barcodeOptions,
      });
    }
  });

  // 从对象恢复
  fabric.Esc13.fromObject = function (object, callback) {
    const instance = new fabric.Esc13(
      object.barcodeText || '8123456789',
      Object.assign({}, object, {
        width: object.width || 600,
        height: object.height || 400,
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

  if (fabric && fabric.Object && fabric.Object._types) {
    if (!fabric.Object._types.includes('Esc13')) {
      fabric.Object._types.push('Esc13');
    }
  }

  console.log('✅ Fabric Esc13 extension loaded (fixed text positioning)');

})(typeof (fabric) !== 'undefined' ? fabric : null);