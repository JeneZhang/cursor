# 扫雷

经典扫雷。纯 HTML / CSS / JS，不用构建，也不依赖外网。

## 怎么玩

直接用浏览器打开 `minesweeper/index.html`。也可以在仓库根目录执行：

```bash
python3 -m http.server 8080
```

然后访问 [http://localhost:8080/minesweeper/](http://localhost:8080/minesweeper/)。

页面上有回到 `../games/index.html` 的链接。合集首页还在未合并的 PR 里时，这个地址会暂时打不开。

## 规则

- 初级 9×9、10 颗雷；中级 16×16、40 颗雷；高级 30×16、99 颗雷
- 第一次点击不会踩雷
- 左键翻开，右键插旗或取消
- 已翻开的数字格上双击：周围旗数等于该数字时，展开其余相邻格
- 翻开全部安全格即获胜；踩雷即失败
- 每个难度的最佳用时记在本机 `localStorage`。读写失败时仍可继续玩

## 测试

```bash
node --test minesweeper/game.test.mjs
```
