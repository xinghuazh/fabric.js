
function initAligningGuidelines(canvas) {
  const DPI = 600;
  const MM_PER_INCH = 25.4;
  const PX_PER_MM = DPI / MM_PER_INCH;
  function mmToPx(mm) { return mm * PX_PER_MM; }
  function pxToMm(px) { return px / PX_PER_MM; }

  var ctx = canvas.getSelectionContext();
  const snapThr = mmToPx(1); // 1mm 吸附阈值
  const drawOffset = mmToPx(2);

  var horzLines = [];
  var vertLines = [];

  // 获取对象的世界坐标边界
  function getObjectBounds(obj) {
    if (obj.type === 'group') {
      const rect = obj.getBoundingRect();
      return {
        left: rect.left,
        top: rect.top,
        right: rect.left + rect.width,
        bottom: rect.top + rect.height,
        centerX: rect.left + rect.width / 2,
        centerY: rect.top + rect.height / 2,
        width: rect.width,
        height: rect.height
      };
    }
    const left = obj.left;
    const top = obj.top;
    const width = obj.getScaledWidth ? obj.getScaledWidth() : obj.width * obj.scaleX;
    const height = obj.getScaledHeight ? obj.getScaledHeight() : obj.height * obj.scaleY;
    const centerX = left + width / 2;
    const centerY = top + height / 2;
    return {
      left: left,
      top: top,
      right: left + width,
      bottom: top + height,
      centerX: centerX,
      centerY: centerY,
      width: width,
      height: height
    };
  }

  function drawVerticalLine(coords) {
    drawLine(
      coords.x + 0.5,
      Math.min(coords.y1, coords.y2),
      coords.x + 0.5,
      Math.max(coords.y1, coords.y2)
    );
  }

  function drawHorizontalLine(coords) {
    drawLine(
      Math.min(coords.x1, coords.x2),
      coords.y + 0.5,
      Math.max(coords.x1, coords.x2),
      coords.y + 0.5
    );
  }

  function drawLine(x1, y1, x2, y2) {
    const vpt = canvas.viewportTransform;
    if (!vpt) return;

    const p1 = fabric.util.transformPoint(new fabric.Point(x1, y1), vpt);
    const p2 = fabric.util.transformPoint(new fabric.Point(x2, y2), vpt);
    
    // 一次性设置样式，避免多次 save/restore
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgb(0,255,0)';
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  }

  function isInRange(value1, value2, threshold) {
    return Math.abs(value1 - value2) <= threshold;
  }

  // 清除所有对齐线
  function clearLines() {
    horzLines.length = 0;
    vertLines.length = 0;
  }

  canvas.on('object:moving', function (e) {
    var activeObject = e.target;
    if (!activeObject) return;

    // 清除之前的线条
    clearLines();

    const vpt = canvas.viewportTransform;
    if (!vpt) return;

    // 获取当前对象的边界
    const objBounds = getObjectBounds(activeObject);
    var horzHit = false;
    var vertHit = false;

    var canvasObjects = canvas.getObjects();
    for (var i = canvasObjects.length; i--;) {
      var target = canvasObjects[i];
      if (target === activeObject) continue;
      if (!target.visible) continue;
      
      const targetBounds = getObjectBounds(target);

      // X中心线对齐
      if (isInRange(targetBounds.centerX, objBounds.centerX, snapThr)) {
        vertHit = true;
        vertLines.push({
          x: targetBounds.centerX,
          y1: Math.min(targetBounds.top, objBounds.top) - drawOffset,
          y2: Math.max(targetBounds.bottom, objBounds.bottom) + drawOffset
        });
        activeObject.set({
          left: targetBounds.centerX - objBounds.width / 2
        });
      }
      
      // 左边缘对齐
      if (isInRange(targetBounds.left, objBounds.left, snapThr)) {
        vertHit = true;
        vertLines.push({
          x: targetBounds.left,
          y1: Math.min(targetBounds.top, objBounds.top) - drawOffset,
          y2: Math.max(targetBounds.bottom, objBounds.bottom) + drawOffset
        });
        activeObject.set({
          left: targetBounds.left
        });
      }
      
      // 右边缘对齐
      if (isInRange(targetBounds.right, objBounds.right, snapThr)) {
        vertHit = true;
        vertLines.push({
          x: targetBounds.right,
          y1: Math.min(targetBounds.top, objBounds.top) - drawOffset,
          y2: Math.max(targetBounds.bottom, objBounds.bottom) + drawOffset
        });
        activeObject.set({
          left: targetBounds.right - objBounds.width
        });
      }

      // Y中心线对齐
      if (isInRange(targetBounds.centerY, objBounds.centerY, snapThr)) {
        horzHit = true;
        horzLines.push({
          y: targetBounds.centerY,
          x1: Math.min(targetBounds.left, objBounds.left) - drawOffset,
          x2: Math.max(targetBounds.right, objBounds.right) + drawOffset
        });
        activeObject.set({
          top: targetBounds.centerY - objBounds.height / 2
        });
      }
      
      // 上边缘对齐
      if (isInRange(targetBounds.top, objBounds.top, snapThr)) {
        horzHit = true;
        horzLines.push({
          y: targetBounds.top,
          x1: Math.min(targetBounds.left, objBounds.left) - drawOffset,
          x2: Math.max(targetBounds.right, objBounds.right) + drawOffset
        });
        activeObject.set({
          top: targetBounds.top
        });
      }
      
      // 下边缘对齐
      if (isInRange(targetBounds.bottom, objBounds.bottom, snapThr)) {
        horzHit = true;
        horzLines.push({
          y: targetBounds.bottom,
          x1: Math.min(targetBounds.left, objBounds.left) - drawOffset,
          x2: Math.max(targetBounds.right, objBounds.right) + drawOffset
        });
        activeObject.set({
          top: targetBounds.bottom - objBounds.height
        });
      }
    }

    // 如果没有命中，清除对应的线条
    if (!horzHit) horzLines.length = 0;
    if (!vertHit) vertLines.length = 0;
  });

  canvas.on('before:render', function () {
    canvas.clearContext(canvas.contextTop);
  });

  canvas.on('after:render', function () {
    // 绘制所有对齐线
    for (var i = vertLines.length; i--;) {
      drawVerticalLine(vertLines[i]);
    }
    for (var i = horzLines.length; i--;) {
      drawHorizontalLine(horzLines[i]);
    }
    // 渲染后清除线条，避免残留
    clearLines();
  });

  canvas.on('mouse:up', function () {
    clearLines();
    canvas.renderAll();
  });
}

