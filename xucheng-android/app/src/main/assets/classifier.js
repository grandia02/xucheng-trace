(function(root,factory){
  const api=factory();
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  root.XuchengClassifier=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  const rules=[
    {id:"body",min:2,positive:[
      [/睡眠|睡觉|打鼾|呼吸暂停|睡眠呼吸/,4,"睡眠与呼吸"],
      [/步数|走路|步行|跑步|骑行|运动|散步|锻炼/,3,"身体活动"],
      [/体重|血压|心率|体检|用药|疼痛|疲劳|饮食|早餐|午餐|晚餐|吃饭|喝水|饮水/,3,"身体观测"],
      [/精力|兴趣|满足感|心情/,1,"主观状态"],
      [/压力.{0,4}(评分|分|状态|记录)|(?:评分|分|状态).{0,4}压力/,2,"压力观测"]
    ],negative:[[/工作压力|项目压力|商务压力|价格压力/,2]]},
    {id:"money",min:2,positive:[
      [/(?:￥|¥)\s*\d|人民币\s*\d|\d+(?:\.\d{1,2})?\s*(?:元|块钱)/,4,"金额"],
      [/收入|工资|到账|报销|退款|收款|支出|花了|消费|付款|购买|转账|还款|存款|账单|预算|利息|负债|资产/,3,"财务行为"],
      [/银行卡|银行账户|家庭预算|发票|税额/,2,"财务资料"]
    ],negative:[[/有价值|价值观|元旦|元气/,2]]},
    {id:"legacy",min:2,positive:[
      [/保险|保单|续保|受益人|遗嘱|交接|恢复码|数字资产|账号交接|账户交接/,3,"长期交接资料"],
      [/密码|密钥|银行卡|银行账户|云盘账号|邮箱账号|手机号|手机卡|订阅|自动扣费/,2,"账户与连续性资料"]
    ],negative:[[/密码练习|密码学|密码算法/,2]]},
    {id:"homeflow",min:2,positive:[
      [/家庭|孩子|学校|物业|水电|维修|缴费|证件|办事|家务|快递|房屋|车辆|家电|装修/,3,"家庭与行政事务"],
      [/家里|家人|家庭成员|设备保养|家庭日程/,2,"家庭场景"]
    ],negative:[[/家庭预算|家庭收入|家庭支出/,0]]},
    {id:"skill",min:2,positive:[
      [/练习|训练|临摹|练字|绘画|吉他|钢琴|编程|三维建模|技能|课程|作品集|基本功/,3,"技能练习"],
      [/学习.{0,8}(?:技能|Python|英语|书法|绘画|编程|摄影)|(?:Python|英语|书法|绘画|编程|摄影).{0,8}(?:学习|练习|训练)/,3,"技能学习"],
      [/每天练|每周练|练习计划|训练计划|练习了/,3,"持续训练"]
    ],negative:[[/研究技能|技能体系|技能模型/,1]]},
    {id:"mind",min:2,positive:[
      [/研究|概念|理论|论文|知识|思考|观点|灵感|认知|资料|证据|读书|阅读|总结|分析|推演|系统论/,2,"知识研究"],
      [/书籍|文献|参考资料|学习笔记|专题/,2,"知识材料"]
    ],negative:[[/练习笔记|训练记录/,1]]},
    {id:"relation",min:2,positive:[
      [/联系|拜访|回访|朋友|同事|生日|聚会|沟通|感谢|同学|客户|联系人|约见|拜访客户|维护关系/,3,"关系互动"],
      [/发消息|打电话|见面|沟通记录|拜访记录/,2,"互动行为"]
    ],negative:[[/客户资料归档|联系人导入/,1]]}
  ];
  const tagRules=[
    ["睡眠",/睡眠|睡觉|打鼾|呼吸暂停/],["运动",/走路|步行|跑步|骑行|运动|散步|锻炼|步数/],
    ["健康观测",/体重|血压|心率|体检|用药|疼痛|疲劳/],["餐饮",/早餐|午餐|晚餐|吃饭|饮食|咖啡|奶茶/],["主观状态",/精力|兴趣|满足感|心情|压力.{0,4}(评分|分|状态|记录)|(?:评分|分|状态).{0,4}压力/],
    ["收入",/收入|工资|到账|报销|退款|收款/],["支出",/支出|花了|消费|付款|购买/],
    ["保险",/保险|保单|续保|受益人/],["订阅",/订阅|会员|自动扣费/],["家庭事务",/家庭|孩子|学校|物业|家务/],
    ["技能学习",/学习.{0,8}(?:技能|Python|英语|书法|绘画|编程|摄影)|(?:Python|英语|书法|绘画|编程|摄影).{0,8}(?:学习|练习|训练)|课程|技能/],["练习",/练习|训练|临摹|练字/],["研究",/研究|论文|理论|概念|证据/],
    ["阅读",/读书|阅读|书籍|文献/],["关系互动",/联系|拜访|回访|朋友|同事|客户|沟通|聚会/],
    ["重要期限",/到期|截止|续保|证件/],["交通",/打车|公交|地铁|加油|停车|交通/],["住房",/房租|物业|水电|燃气|住房/],["医疗健康",/医院|药物|看病|体检|医疗/],["合同凭证",/合同|发票|收据|凭证|验收/]
  ];
  const splitter=/[。！？!?；;，,\n]+|然后|随后|接着|另外|同时|并且|再去|还要/;
  function classifyOne(text){
    const s=String(text||"").trim();const scored=[];
    for(const rule of rules){
      let score=0;const evidence=[];
      for(const [re,weight,label] of rule.positive){if(re.test(s)){score+=weight;evidence.push(label);}}
      for(const [re,penalty] of rule.negative){if(re.test(s))score-=penalty;}
      if(score>=rule.min)scored.push({id:rule.id,score,evidence:[...new Set(evidence)]});
    }
    scored.sort((a,b)=>b.score-a.score);
    const domains=scored.map(x=>x.id);
    const tags=tagRules.filter(x=>x[1].test(s)).map(x=>x[0]);
    const max=scored[0]?.score||0;
    const confidence=max>=4?"高":max>=2?"中":"低";
    return {domains:domains.length?domains:["general"],primaryDomain:domains[0]||"general",scores:scored,tags:[...new Set(tags)],evidence:scored.flatMap(x=>x.evidence),confidence};
  }
  function splitSegments(text){
    const parts=String(text||"").split(splitter).map(x=>x.trim()).filter(x=>x.length>=3);
    const segments=parts.map(text=>({text,...classifyOne(text)}));
    return segments.filter(x=>x.domains[0]!=="general");
  }
  function classify(text){
    const whole=classifyOne(text);
    const segments=splitSegments(text);
    return {...whole,segments};
  }
  return {classify,classifyOne,splitSegments};
});