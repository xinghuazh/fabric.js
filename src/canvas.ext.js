(function (fabric) {
  'use strict';
  if (!fabric) {
    console.warn('Fabric.js is not loaded');
    return;
  }

  // ========== 自定义属性（默认值） ==========
  fabric.Canvas.prototype.activeLayer = 'K'; // kcmy

  // ========== 自定义方法 ==========
  fabric.Canvas.prototype.onKeyDown = function (e) {
    const canvas = this;
    console.log("Canvas.prototype.onKeyDown", e);

    do {
      // ctrl + a
      if (e.ctrlKey && ((e.key === 'a') || (e.key === 'A'))) {
        e.preventDefault();
        const toSelect = [];
        canvas.forEachObject((obj) => {
          if (obj.isBackground()) return;
          if (obj.selectable && obj.evented) {
            toSelect.push(obj);
          }
        });
        if (toSelect.length > 0) {
          const sel = new fabric.ActiveSelection(toSelect, {
            canvas: canvas
          });
          canvas.setActiveObject(sel);
          canvas.renderAll();
        }
        break;
      }
      // ctrl + s
      if (e.ctrlKey && ((e.key === 's') || (e.key === 'S'))) {
        e.preventDefault();
        console.log("Canvas.prototype.save", e);
        break;
      }

      // 上下左右移动
      var activeObject = canvas.getActiveObject();
      if (!activeObject) break;

      var step = e.shiftKey ? 50 : 5;
      switch (e.key) {
        case 'Delete':
        case 'Backspace': // 兼容删除键
          canvas.remove(activeObject);
          canvas.renderAll();
          e.preventDefault();
          break;
        case 'ArrowLeft': // 左移
          activeObject.left -= step;
          activeObject.setCoords(); // 更新对象的坐标缓存
          canvas.renderAll();
          e.preventDefault();
          break;
        case 'ArrowRight': // 右移
          activeObject.left += step;
          activeObject.setCoords();
          canvas.renderAll();
          e.preventDefault();
          break;
        case 'ArrowUp': // 上移
          activeObject.top -= step;
          activeObject.setCoords();
          canvas.renderAll();
          e.preventDefault();
          break;
        case 'ArrowDown': // 下移
          activeObject.top += step;
          activeObject.setCoords();
          canvas.renderAll();
          e.preventDefault();
          break;
        default:
          break;
      }

    } while (0);
  };

  var clipCtx = {
    clipboardData: null,
    xoff: 0,
    yoff: 0,
  };

  fabric.Canvas.prototype.onCopy = function (e) {
    const canvas = this;
    console.log("Canvas.prototype.onCopy", e);
    var activeObject = canvas.getActiveObject();

    e.preventDefault(); // 阻止浏览器的默认复制行为
    if (activeObject) {
      // 将选中的对象克隆并序列化为 JSON
      // 注意：使用 toJSON 方法，并传入需要包含的属性
      clipCtx.clipboardData = activeObject.toJSON();
      clipCtx.xoff = 20;
      clipCtx.yoff = 20;

      console.log('已复制对象:', activeObject.type);
    }
  };
  fabric.Canvas.prototype.onPaste = function (e) {
    const canvas = this;
    console.log("Canvas.prototype.onPaste", e);

    e.preventDefault(); // 阻止浏览器的默认粘贴行为
    if (!clipCtx.clipboardData) return;

    // 从 JSON 数据中加载对象
    // 使用 fabric.util.enlivenObjects 来还原对象
    fabric.util.enlivenObjects(
      [clipCtx.clipboardData], // 注意：需要传入数组
      function (objects) {
        let obj = objects[0];
        if (!obj) return;

        obj.set({
          left: obj.left + clipCtx.xoff,
          top: obj.top + clipCtx.yoff,
          evented: true,
          selectable: true
        });
        canvas.add(obj);
        canvas.discardActiveObject();
        canvas.setActiveObject(obj);
        canvas.renderAll();

        clipCtx.xoff += 20;
        clipCtx.yoff += 20;
      },
      null // reviver 参数，通常不需要
    );
  };
  fabric.Canvas.prototype.onSave = function (e) {
    const canvas = this;
    console.log("Canvas.prototype.onSave", e);
    e.preventDefault(); // 阻止浏览器的默认粘贴行为
  };


  fabric.Canvas.prototype.initKeyMap = function () {
    fabric.util.addListener(fabric.document, 'keydown', this.onKeyDown.bind(this));
    fabric.util.addListener(fabric.document, 'copy', this.onCopy.bind(this));
    fabric.util.addListener(fabric.document, 'cut', this.onCopy.bind(this));
    fabric.util.addListener(fabric.document, 'paste', this.onPaste.bind(this));
    fabric.util.addListener(fabric.document, 'save', this.onSave.bind(this));
  };

  // ========== 序列化支持 ==========
  var originalToObject = fabric.Canvas.prototype.toObject;
  fabric.Canvas.prototype.toObject = function (propertiesToInclude) {
    return originalToObject.call(this, [
      'activeLayer',
    ].concat(propertiesToInclude || []));
  };

})(typeof fabric !== 'undefined' ? fabric : null);

