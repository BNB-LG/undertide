// All positions use a 720-unit-high camera. Grids are only a layout aid.
// A room is reconstructed from its immutable description at a checkpoint.
(function (G) {
  'use strict';
  const coast=(x,end,y=526,kind='rock')=>({x,w:end-x,y,kind});
  const pier=(x,end,y=526)=>coast(x,end,y,'pier');
  const deck=(x,end,y)=>coast(x,end,y,'deck');
  const span=(x,end,y,trigger,type='bridge',dx=0,dy=0,period=5)=>({
    x,w:end-x,y,trigger,type,dx,dy,period
  });
  const mark=(x,y,kind,key)=>({x,y,kind,key});
  const bell=(x,y,key)=>mark(x,y,'bell',key);
  const lever=(x,y,key)=>mark(x,y,'lever',key);
  const exit=(x,y)=>bell(x,y,'exit');
  const weight=(x,y,end,key)=>({x,y,end,key});
  const gate=(x,y,key)=>({x,y,key});
  const echo=(x,end,y)=>span(x,end,y,'echo','echo');
  G.TIDE_LEVELS = [
    {
      name:'雾隐林', latin:'THE DROWNED WOOD', image:'wood', 
      line:'海水漫过了旧路。林子里还回荡着第一声钟响。',
      platforms:[coast(-850,805), coast(927,1350,496), pier(1350,1670,496), coast(2070,2490,510),coast(2590,2800,449),pier(2915,3330,486),coast(3710,4140,518),pier(4140,4780,518)],
      devices:[bell(1535,496,'wake'),exit(4470,518)],
      spans:[span(1669,2071,497,'wake'),echo(3380,3650,486)],
      gates:[],weights:[],shard:[2695,317],
      checks:[[308,526],[1170,496],[2190,510],[3085,486],[3900,518]],
      hints:[[0,490,'move'],[490,805,'jump'],[1300,1660,'bell'],[3075,3340,'echo'],[4110,4410,'exit']]
    },{
      name:'搁浅船坞',latin:'THE STRANDED DOCK',image:'harbor',
      line:'船都离了港，码头还在等一个压住踏板的人。',
      platforms:[pier(-700,1450),pier(1560,2045,470),pier(2740,3200,493),coast(3310,4700,516),deck(3820,3970,347),pier(4700,5120,516)],
      devices:[lever(1890,470,'ferry'),exit(4825,516)],
      weights:[weight(608,526,973,'cargo'),weight(3550,516,3830,'lock')],
      gates:[gate(1190,526,'cargo'),gate(4100,516,'lock')],
      spans:[span(2070,2260,484,'ferry','ferry',450,0,6.4)],
      shard:[3900,290],
      checks:[[275,526],[1340,526],[1755,470],[2860,493],[3430,516],[4310,516]],
      hints:[[250,980,'push'],[1650,2020,'ferry'],[3370,3700,'crate']]
    },{
      song:[2,1,3],name:'沉钟泵站',latin:'THE PUMP HOUSE',image:'pumps',
      line:'泵站的钟声停了。有人把开关留在了高处。',
      platforms:[pier(-700,1340,535),deck(1010,1390,369),pier(1650,2135,386),pier(2220,2750,471),pier(3250,3820,502),pier(4460,6250,438)],
      devices:[lever(1270,369,'liftgate'),bell(2600,471,'raise'),lever(3690,502,'rail'),bell(4840,438,'tone1'),bell(5070,438,'tone2'),bell(5300,438,'tone3'),exit(5960,438)],
      weights:[weight(550,535,948,'pad')],
      gates:[gate(1830,386,'liftgate'),gate(5570,438,'song')],
      spans:[span(1340,1651,386,'liftgate'),span(2770,2980,493,'raise','ferry',230,-78,5.3),
        span(3850,4030,490,'rail','ferry',380,-80,5.8)],
      checks:[[290,535],[1995,386],[2390,471],[3440,502],[4580,438],[5740,438]],
      shard:[3080,293],
      hints:[[175,985,'climb'],[1000,1360,'lever'],[2320,2700,'rail'],[3485,3810,'rail'],[4600,5490,'song']]
    },{
      name:'归航灯塔',latin:'THE LAST LIGHT',image:'light',
      line:'潮声盖过了呼喊。把最后一盏灯送到海上。',
      platforms:[coast(-700,770,525),pier(1510,2420,480),pier(3140,3680,434),coast(4470,4990,483),coast(5100,5350,420),pier(5440,6150,393)],
      devices:[bell(2265,480,'high'),lever(3545,434,'last'),exit(5850,393)],
      weights:[weight(1700,480,2000,'tail')],gates:[gate(2140,480,'tail')],
      spans:[echo(820,1030,510),echo(1150,1380,453),span(2450,2640,494,'high','ferry',420,-90,6.2),
        span(3700,3880,445,'last','ferry',225,55,4.9),echo(4220,4400,473)],
      checks:[[280,525],[1595,480],[2320,480],[3310,434],[4650,483],[5560,393]],
      shard:[1260,333],
      hints:[[300,760,'relay'],[2250,2420,'rail'],[3360,4140,'together'],[5500,5790,'final']]
    }
  ];
})(globalThis);
