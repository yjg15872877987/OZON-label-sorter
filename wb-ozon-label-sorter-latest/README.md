# WB/Ozon诚实标签分区工具 阶段1

面向WB/Ozon婴儿鞋、童鞋诚实标签PDF的浏览器本地分区工具。

## 阶段1已完成

- PDF多选导入
- ZIP导入并读取内部PDF条目
- 按 `款号+颜色+尺码-序号.pdf` 聚合型号
- 支持款号中带短横线，例如 `1412-1黑色13CM-16.pdf`
- 显示PDF总张数、型号数量、异常命名数量
- 顶部参数栏：主文件夹名称、箱号、箱唛顺序号
- Chrome本地目录授权按钮
- 导入完成确认弹窗

## PDF安全红线

当前阶段不读取PDF页面，不渲染二维码，不压缩，不合并，不拆页，不修改PDF内容。程序只读取文件名、ZIP条目名和文件对象引用。

## 本地运行

```bash
npm install
npm run dev
```

打开：

```text
http://127.0.0.1:5173
```

## 验证命令

```bash
npm test
npm run build
npm audit --audit-level=high
```

## Vercel部署

项目已包含 `vercel.json`：

```json
{
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "framework": "vite"
}
```

在已登录Vercel账号的环境执行：

```bash
vercel
```
