# art 文件夹

游戏的图片按用途分在下面这些文件夹里（tools/organize_art.py 整理，12/17）。新图可以直接放进 art/，
然后运行 `python3 tools/organize_art.py`：它会把图移到对应的文件夹，并更新 data/art_index.js（游戏靠它找图）。
数据文件里只写文件名，不写文件夹；两张图不能同名。

- `ingredients/`（21 张）食材：每种食材的图（data/menu.js 的 ingredients）
- `dishes/`（88 张）菜品：每道菜的图（data/menu.js 的 recipes）
- `characters/`（54 张）人物：同学和顾客类型（customer_*）、表情（*_wait / _happy / _disgust）、封面姿势（cover_<名字>）、送菜的 Jay
- `figurines/`（11 张）手办：庙会和手办收藏用的手办（figure_*；figurine_* 是更早的一版，游戏没有用到）
- `shrine/`（14 张）食神：食神神龛、包子食神、魔法厨具（tool_*）、福袋道具（item_*）、福袋、神秘炖锅
- `fair/`（9 张）庙会：摊位、遮阳棚、灯笼、已售和售罄木牌、台座（ui_fair_*），蒸笼盲盒（ui_blindbox_*）
- `kitchen/`（21 张）厨房和界面装饰：灶台、锅、托盘、货架、订单纸、印章、木框、金币等（ui_*、panel_*）
- `icons/`（11 张）小图标：结算和每日总结里的图标（icon_*）
- `backgrounds/`（4 张）背景：餐厅柜台和封面的背景图（restaurant_*、cover_restaurant_background、cover_ten_customers）
