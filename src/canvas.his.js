
/**
 * 1.图层管理
 */

(function (fabric) {
  'use strict';
  if (!fabric) {
    console.warn('Fabric.js is not loaded');
    return;
  }

  // ============ 历史管理器 ============
  class historyManager {
    constructor(canvas, maxHistory = 50) {
      this.canvas = canvas;
      this.maxHistory = maxHistory;
      this.undoStack = [];  // 撤销栈
      this.redoStack = [];  // 重做栈
      this.isRestoring = false;     // 防止在恢复过程中重复记录
      this.currentIndex = -1;       // 当前状态索引

      // 自动记录初始状态
      this.saveState();
    }

    // 保存当前状态
    saveState() {
      if (this.isRestoring) return;

      // 序列化画布（包含所有对象）
      const state = this.canvas.toJSON();

      // 如果当前不在历史末尾，截断后面的历史
      if (this.currentIndex < this.undoStack.length - 1) {
        this.undoStack = this.undoStack.slice(0, this.currentIndex + 1);
      }

      // 添加新状态
      this.undoStack.push(state);
      this.currentIndex++;

      // 清空重做栈（新操作后，重做失效）
      this.redoStack = [];

      // 限制历史数量
      if (this.undoStack.length > this.maxHistory) {
        this.undoStack.shift();
        this.currentIndex--;
      }

      // 更新界面（如果有按钮）
      this.updateButtons();
    }

    // 撤销
    undo() {
      if (this.currentIndex <= 0) {
        console.log('没有可撤销的操作');
        return;
      }

      // 保存当前状态到重做栈
      const currentState = this.canvas.toJSON();
      this.redoStack.push(currentState);

      // 恢复到上一个状态
      this.currentIndex--;
      this.restoreState(this.undoStack[this.currentIndex]);

      console.log(`✅ 撤销成功 (索引: ${this.currentIndex})`);
      this.updateButtons();
    }

    // 重做
    redo() {
      if (this.redoStack.length === 0) {
        console.log('没有可重做的操作');
        return;
      }

      // 从重做栈取出
      const state = this.redoStack.pop();

      // 保存当前状态到历史栈
      const currentState = this.canvas.toJSON();
      this.undoStack.push(currentState);
      this.currentIndex++;

      // 恢复状态
      this.restoreState(state);

      console.log(`✅ 重做成功 (索引: ${this.currentIndex})`);
      this.updateButtons();
    }

    // 恢复到指定状态
    restoreState(state) {
      this.isRestoring = true;

      // 清空画布
      this.canvas.clear();

      // 从 JSON 加载对象
      this.canvas.loadFromJSON(state, () => {
        this.canvas.renderAll();
        this.isRestoring = false;
        this.canvas.fire('history:restored'); // 触发自定义事件
      });
    }

    // 是否可撤销
    canUndo() {
      return this.currentIndex > 0;
    }

    // 是否可重做
    canRedo() {
      return this.redoStack.length > 0;
    }

    // 更新 UI 按钮状态（可选）
    updateButtons() {
      // 你可以在这里更新页面上的按钮状态
      const undoBtn = document.getElementById('undoBtn');
      const redoBtn = document.getElementById('redoBtn');
      if (undoBtn) undoBtn.disabled = !this.canUndo();
      if (redoBtn) redoBtn.disabled = !this.canRedo();
    }

    // 清空历史
    clear() {
      this.undoStack = [];
      this.redoStack = [];
      this.currentIndex = -1;
      this.saveState();
      this.updateButtons();
    }
  }

  // ========== 自定义方法 ==========
  let history = 0;

  fabric.Canvas.prototype.clearHistory = function () {
    const canvas = this;
    
    if (history) {
      history.clear();
    }
  };

  fabric.Canvas.prototype.initHistory = function () {
    const canvas = this;

    // 创建历史管理器
    history = new historyManager(canvas, 30); // 最多保存30步

    // ============ 监听操作自动记录 ============
    // 监听所有会导致画布变化的事件
    const events = [
      'object:added',
      'object:removed',
      'object:modified',   // 移动、缩放、旋转等
      'object:rotated',
      'object:scaled',
      'object:moved',
      'object:skewed',
      'path:created',
      'selection:created',
      'selection:updated',
      'selection:cleared',
      'mouse:up'           // 鼠标释放时也记录
    ];

    events.forEach(eventName => {
      canvas.on(eventName, function (e) {
        // 在对象修改完成后记录
        if (eventName === 'object:modified') {
          history.saveState();
        }
        // 对于添加/删除，立即记录
        else if (['object:added', 'object:removed'].includes(eventName)) {
          history.saveState();
        }
      });
    });

    // 特殊处理：鼠标拖拽移动对象
    let isDragging = false;
    canvas.on('mouse:down', () => { isDragging = true; });
    canvas.on('mouse:up', () => {
      if (isDragging) {
        // 拖拽结束后记录一次
        setTimeout(() => history.saveState(), 100);
        isDragging = false;
      }
    });

    //
    function onKeyDown(e) {
      console.log("Canvas.his.onKeyDown", e);

      do {
        // ctrl + z
        if (e.ctrlKey && ((e.key === 'z') || (e.key === 'Z'))) {
          e.preventDefault();
          console.log("UNDO", e);
          history.undo();
          break;
        }
        // ctrl + r
        if (e.ctrlKey && ((e.key === 'r') || (e.key === 'R') || (e.key === 'y'))) {
          e.preventDefault();
          console.log("REDO", e);
          history.redo();
          break;
        }
      } while (0);
    };

    fabric.util.addListener(fabric.document, 'keydown', onKeyDown.bind(canvas));
  };

})(typeof fabric !== 'undefined' ? fabric : null);

