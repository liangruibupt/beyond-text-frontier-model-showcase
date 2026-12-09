{
  const dimensions = 'https://engineering.purdue.edu/~propulsi/propulsion/jets/tfans/cfm56.html';
  const limits = 'https://www.easa.europa.eu/en/downloads/7797/en';
  const inspection = 'https://www.scribd.com/document/649123274/ESN645953-Borescope-Inspection-Report-2019-12-21';
  const fan = 'https://www.ntsb.gov/investigations/AccidentReports/Reports/AAR1903.pdf';
  const cycle = 'https://pubmed.ncbi.nlm.nih.gov/38356681/';
  window.TURBOFAN_SPEC = {
    facts: {
      lengthM: { value: 2.60, source: dimensions },
      fanDiameterM: { value: 1.735, source: dimensions },
      bypassRatio: { value: 5.5, source: dimensions },
      overallPressureRatio: { value: 35.5, source: dimensions },
      maxLowSpoolRpm: { value: 5200, source: limits },
      maxHighSpoolRpm: { value: 15183, source: limits },
      turbineInletRangeK: { value: [1400, 1525], source: cycle },
    },
    // Rotor counts in flow order. Each array element represents one stage.
    bladesPerStage: {
      fan: { value: [24], source: fan },
      booster: { value: [64, 70, 70, 68], source: inspection },
      hpc: { value: [38, 53, 60, 68, 75, 82, 82, 80, 76], source: inspection },
      hpt: { value: [80], source: inspection },
      lpt: { value: [162, 150, 150, 134], source: inspection },
    },
    parts: [
      {
        "id": "nacelle",
        "zh": "短舱",
        "en": "Nacelle",
        "function": "包覆发动机并形成外流面",
        "material": "涂漆复合材料夹层",
        "principle": "平滑的外壁让气流绕过发动机，内部空间容纳附件。"
      },
      {
        "id": "inlet-lip",
        "zh": "进气唇口",
        "en": "Inlet lip",
        "function": "引导来流进入风扇",
        "material": "铝合金",
        "principle": "圆滑的前缘使不同迎角的来流都能沿内壁转向，减少进气分离。"
      },
      {
        "id": "spinner",
        "zh": "风扇整流锥",
        "en": "Fan spinner",
        "function": "将来流引向叶片",
        "material": "铝合金",
        "principle": "锥面随轮毂旋转，将中心附近的空气平顺地引入环形流道。"
      },
      {
        "id": "fan",
        "zh": "风扇",
        "en": "Fan",
        "function": "加速大流量空气",
        "material": "钛合金宽弦叶片",
        "principle": "低压轴带动叶片对气流做功。大部分空气经过外涵道向后排出，其余进入核心机。"
      },
      {
        "id": "fan-case",
        "zh": "风扇机匣",
        "en": "Fan case",
        "function": "围护风扇转子",
        "material": "铝合金",
        "principle": "机匣形成叶尖外边界，并在叶片脱落时承受径向冲击。"
      },
      {
        "id": "outlet-guide-vanes",
        "zh": "出口导向叶片",
        "en": "Outlet guide vanes",
        "function": "整直外涵气流",
        "material": "铝合金",
        "principle": "静止叶栅将风扇出口的旋转气流转向轴向，减小下游旋流损失。"
      },
      {
        "id": "booster",
        "zh": "增压级",
        "en": "Low-pressure compressor",
        "function": "提高核心机入口压力",
        "material": "钛合金",
        "principle": "风扇后的动叶向内涵气流输入轴功，静叶扩压并调整下一级的进气角度。"
      },
      {
        "id": "hpc",
        "zh": "高压压气机",
        "en": "High-pressure compressor",
        "function": "为燃烧室提供高压空气",
        "material": "前级钛合金、后级镍基合金",
        "principle": "高压轴驱动多排动叶连续对空气做功。交错的静叶使气流减速增压并重新定向。"
      },
      {
        "id": "combustor",
        "zh": "环形燃烧室",
        "en": "Annular combustor",
        "function": "持续加热核心气流",
        "material": "镍基高温合金火焰筒",
        "principle": "周向喷嘴将燃油雾化，油气在火焰筒内燃烧。下游掺混空气使进入涡轮的温度更均匀。"
      },
      {
        "id": "hpt",
        "zh": "高压涡轮",
        "en": "High-pressure turbine",
        "function": "驱动高压压气机",
        "material": "带热障涂层的镍基高温合金",
        "principle": "导向叶片将热气流加速并转向，动叶改变其角动量，取得轴功。"
      },
      {
        "id": "lpt",
        "zh": "低压涡轮",
        "en": "Low-pressure turbine",
        "function": "驱动风扇与增压级",
        "material": "镍基高温合金",
        "principle": "燃气经过高压涡轮后继续膨胀，多级动叶将能量传给低压轴。"
      },
      {
        "id": "exhaust-cone",
        "zh": "排气锥",
        "en": "Exhaust cone",
        "function": "形成内涵排气通道的内壁",
        "material": "耐热合金薄板",
        "principle": "渐缩的中心体引导涡轮后的气流汇向尾部，减少轴心附近的回流。"
      },
      {
        "id": "core-nozzle",
        "zh": "内涵喷管",
        "en": "Core nozzle",
        "function": "加速核心机排气",
        "material": "镍基耐热合金",
        "principle": "燃气在喷管内膨胀，将剩余压力能转为向后的射流动能。"
      },
      {
        "id": "lp-shaft",
        "zh": "低压轴",
        "en": "Low-pressure shaft",
        "function": "向前传递低压涡轮扭矩",
        "material": "高强度合金钢",
        "principle": "细长的内轴穿过高压轴，将后方涡轮与前方风扇和增压级连接起来。"
      },
      {
        "id": "hp-shaft",
        "zh": "高压轴",
        "en": "High-pressure shaft",
        "function": "连接高压转子",
        "material": "合金钢",
        "principle": "空心外轴把高压涡轮的扭矩传给高压压气机，可与内轴以不同转速旋转。"
      },
      {
        "id": "gearbox",
        "zh": "附件齿轮箱",
        "en": "Accessory gearbox",
        "function": "带动泵和发电机",
        "material": "铝合金壳体、钢制齿轮",
        "principle": "传动轴从核心转子取力，啮合齿轮按各附件需要的速比输出动力。"
      },
      {
        "id": "plumbing",
        "zh": "外部管路",
        "en": "External plumbing",
        "function": "输送燃油、滑油和引气",
        "material": "不锈钢管、金属编织软管",
        "principle": "独立管路分别向喷嘴供油、向轴承输送滑油及导出压缩空气。卡箍与支架限制管路振动。"
      },
      {
        "id": "wiring-harness",
        "zh": "电气线束",
        "en": "Wiring harness",
        "function": "连接传感器、控制器与执行器",
        "material": "绝缘铜导线、编织护套",
        "principle": "导线传递供电和测量信号，护套及固定点保护线芯免受振动磨损。"
      },
    ],
  };
}
