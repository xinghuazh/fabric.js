
import os
import re

def replace_fabric(input_file, output_file):
  with open(input_file, 'r', encoding='utf-8-sig') as f:
    content = f.read()
  
  # 定义替换规则（按长度降序排列）
  replacements = [
    ('fabricjs',    '_0xfabcjs1'),      # 先替换更长的
    ('Fabric.js',   '_0xfabc3js'),      # 先替换更长的
    ('fabric.',     '_0xfabc.'),        # fabric.xxx -> myLib.xxx
    ('fabric',      '_0xfabc'),         # 最后替换单独的 fabric
    ('clearFabricFontCache',     'clearFontCache'),
    
    ('bwipp',           '__0xbc'),
    ('bwipjs',          '__0xbc1js'),
    ('bwip-js',         '__0xbc2js'),
    ('BWIPJS_VERSION',  '__0xbc20'),
    ('BWIPP_VERSION',   '__0xbc30'),
  ]
  
  # 执行替换
  count = 0
  for old, new in replacements:
    old_count = content.count(old)
    if old_count > 0:
      content = content.replace(old, new)
      count += old_count
      print(f"Replace '{old}' -> '{new}': {old_count} ")

  # 写入输出
  with open(output_file, 'w', encoding='utf-8') as f:
    f.write(content)
  
  print(f"Finished, replaced {count} ")
  return content

# uglifyjs
cmd = "node build.js modules=ALL exclude=gestures,accessors requirejs minifier=uglifyjs"
os.system(cmd)

# # npm install javascript-obfuscator -g
# cmd = "javascript-obfuscator dist/fabric.min.js --compact true --self-defending false"
# os.system(cmd)

# # 替换特定字符
# replace_fabric('dist/fabric-obfuscated.min.js', 'dist/fab.bundle1.js')

# # 再压缩打包
# cmd = "terser dist/fab.bundle1.js --compress --mangle --output dist/fab.bundle.js"
# os.system(cmd)
