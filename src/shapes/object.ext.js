(function (fabric) {
  'use strict';

  if (!fabric) {
    console.warn('Fabric.js is not loaded');
    return;
  }

  // ========== 自定义属性（默认值） ==========
  fabric.Object.prototype.layerMask = 0xf; // kcmy

  // ========== 自定义方法 ==========
  fabric.Object.prototype.setLayerMask = function (mask) {
    this.set('layerMask', mask);
    return this;
  };
  fabric.Object.prototype.setLayerName = function (name) {
    switch (name) {
    case 'K':
    default:
      this.set('layerMask', 0x0001);
      break;
    case 'C':
      this.set('layerMask', 0x0002);
      break;
    case 'M':
      this.set('layerMask', 0x0004);
      break;
    case 'Y':
      this.set('layerMask', 0x0008);
      break;
    }
    return this;
  };

  fabric.Object.prototype.isLayer = function (name) {
    switch (name) {
    case 'background':
    case 'B':
      return (this.layerMask & 0x8000) ? true : false;
    case 'blend':
    case 'X':
      return (this.layerMask & 0x7fff) ? true : false;
    case 'K':
      return (this.layerMask & 0x0001) ? true : false;
    case 'C':
      return (this.layerMask & 0x0002) ? true : false;
    case 'M':
      return (this.layerMask & 0x0004) ? true : false;
    case 'Y':
      return (this.layerMask & 0x0008) ? true : false;
    }
    return false;
  };

  fabric.Object.prototype.getLayerMask = function () {
    return this.layerMask;
  };

  fabric.Object.prototype.setBackground = function (en) {
    if (en) {
      this.set('layerMask', this.layerMask | 0x8000);
    } else {
      this.set('layerMask', this.layerMask & ~0x8000);
    }
    return this;
  };

  fabric.Object.prototype.isBlend = function () {
    return (this.layerMask & 0x7fff) ? true : false;
  };

  fabric.Object.prototype.isBackground = function () {
    return (this.layerMask & 0x8000) ? true : false;
  };

  // ========== 序列化支持 ==========
  var originalToObject = fabric.Object.prototype.toObject;
  fabric.Object.prototype.toObject = function (propertiesToInclude) {
    return originalToObject.call(this, [
      'layerMask',
    ].concat(propertiesToInclude || []));
  };

})(typeof fabric !== 'undefined' ? fabric : null);

