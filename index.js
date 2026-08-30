const si = require('systeminformation');
const { Schema } = require('koishi');

// ============================
// 配置定义
// ============================
exports.Config = Schema.object({
  cpu: Schema.object({
    enabled: Schema.boolean().default(true).description('是否显示 CPU 模块'),
    label: Schema.string().default('CPU').description('模块标题'),
    showCores: Schema.boolean().default(true).description('显示物理核心数'),
    showThreads: Schema.boolean().default(true).description('显示逻辑核心/线程数'),
    showFrequency: Schema.boolean().default(true).description('显示当前运行频率'),
  }).description('CPU 设置'),

  ram: Schema.object({
    enabled: Schema.boolean().default(true).description('是否显示内存模块'),
    label: Schema.string().default('RAM').description('模块标题'),
    showTotal: Schema.boolean().default(true).description('显示总容量'),
    showUsed: Schema.boolean().default(true).description('显示已用容量'),
    showPercent: Schema.boolean().default(true).description('显示使用率'),
  }).description('内存设置'),

  gpu: Schema.object({
    enabled: Schema.boolean().default(true).description('是否显示 GPU 模块'),
    label: Schema.string().default('GPU').description('模块标题'),
    vramUnavailable: Schema.string().default('不适用').description('显存不可用时的占位文本'),
    experimental: Schema.object({
      enabled: Schema.boolean().default(false).description('启用实验性显存修正功能（可能不稳定）'),
      overrides: Schema.array(
        Schema.object({
          keyword: Schema.string().required().description('显卡型号关键词（包含即匹配）'),
          vramMB: Schema.number().required().description('修正后的显存大小（单位：MB）'),
        })
      ).default([]).description('显存修正规则列表（顺序匹配，命中即停）'),
    }).description('实验性功能（显存修正）'),
  }).description('GPU 设置'),

  global: Schema.object({
    title: Schema.string().default('系统运行状态').description('完整报告的主标题'),
    titlePartial: Schema.string().default('部分系统运行状态').description('带参数时的主标题'),
  }).description('全局设置'),
});

// ============================
// 插件主体
// ============================
module.exports = (ctx, config) => {
  // 防御性合并默认值（避免 config 不完整）
  const defaultConfig = {
    cpu: { enabled: true, label: 'CPU', showCores: true, showThreads: true, showFrequency: true },
    ram: { enabled: true, label: 'RAM', showTotal: true, showUsed: true, showPercent: true },
    gpu: { enabled: true, label: 'GPU', vramUnavailable: '不适用', experimental: { enabled: false, overrides: [] } },
    global: { title: '系统运行状态', titlePartial: '部分系统运行状态' }
  };

  const merge = (target, source) => {
    for (const key of Object.keys(source)) {
      if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
        if (!target[key]) target[key] = {};
        merge(target[key], source[key]);
      } else {
        if (target[key] === undefined) target[key] = source[key];
      }
    }
    return target;
  };
  merge(config, defaultConfig);

  ctx.command('sysinfo')
    .alias('info')
    .option('system', '-s  显示操作系统信息')
    .option('cpu', '-c  显示 CPU 信息')
    .option('ram', '-r  显示内存信息')
    .option('gpu', '-g  显示 GPU 信息')
    .action(async ({ session, options }) => {
      try {
        const [cpu, cpuSpeed, mem, graphics, osInfo, time] = await Promise.all([
          si.cpu(),
          si.cpuCurrentSpeed(),
          si.mem(),
          si.graphics(),
          si.osInfo(),
          si.time()
        ]);

        // 内存
        const memTotal = mem.total / 1024 / 1024 / 1024;
        const memUsed = (mem.active || mem.used) / 1024 / 1024 / 1024;
        const memPercent = ((memUsed / memTotal) * 100).toFixed(1);

        // CPU
        let currentSpeed = 'N/A';
        if (cpuSpeed.avg) {
          currentSpeed = cpuSpeed.avg.toFixed(2) + ' GHz';
        } else if (cpuSpeed.cores && cpuSpeed.cores.length > 0) {
          currentSpeed = cpuSpeed.cores[0].toFixed(2) + ' GHz';
        }

        // GPU 显存修正（实验性）
        if (config.gpu.experimental.enabled) {
          const overrides = config.gpu.experimental.overrides || [];
          if (graphics.controllers && graphics.controllers.length > 0) {
            for (const g of graphics.controllers) {
              for (const rule of overrides) {
                if (g.model && g.model.includes(rule.keyword)) {
                  g.vram = rule.vramMB;
                  break;
                }
              }
            }
          }
        }

        let gpuInfo = 'N/A';
        if (graphics.controllers && graphics.controllers.length > 0) {
          gpuInfo = graphics.controllers
            .map((g, index) => {
              let line = `- GPU ${index}: ${g.model}`;
              const totalMB = g.vram || g.memoryTotal || 0;
              const usedMB = g.memoryUsed || g.vramUsed || 0;

              if (totalMB > 100) {
                const totalGB = (totalMB / 1024).toFixed(1);
                const usedGB = (usedMB / 1024).toFixed(1);
                if (usedMB > 0) {
                  line += ` (${usedGB} GB / ${totalGB} GB)`;
                } else {
                  line += ` (${config.gpu.vramUnavailable} / ${totalGB} GB)`;
                }
              } else if (totalMB > 0) {
                const totalGB = (totalMB / 1024).toFixed(1);
                line += ` (${config.gpu.vramUnavailable} / ${totalGB} GB)`;
              }
              return line;
            })
            .join('\n');
        }

        // 参数判断
        const hasOption = options.system || options.cpu || options.ram || options.gpu;
        const showSystem = hasOption ? !!options.system : true;
        const showCpu = hasOption ? !!options.cpu : true;
        const showRam = hasOption ? !!options.ram : true;
        const showGpu = hasOption ? !!options.gpu : true;

        // 组装各部分
        const parts = [];

        if (showSystem) {
          parts.push(`**操作系统**
\`\`\`
${osInfo.distro} ${osInfo.release}
系统架构：${osInfo.arch}
运行时间：${Math.floor(time.uptime / 3600)} 小时 ${Math.floor((time.uptime % 3600) / 60)} 分钟
\`\`\``);
        }

        if (showCpu && config.cpu.enabled) {
          const cpuParts = [];
          const label = config.cpu.label || 'CPU';
          if (config.cpu.showCores) cpuParts.push(`物理核心：${cpu.physicalCores}`);
          if (config.cpu.showThreads) cpuParts.push(`逻辑核心：${cpu.cores}`);
          if (config.cpu.showFrequency) cpuParts.push(`运行频率：${currentSpeed}`);
          parts.push(`**${label}：${cpu.manufacturer} ${cpu.brand}**
\`\`\`
${cpuParts.join('\n')}
\`\`\``);
        }

        if (showRam && config.ram.enabled) {
          const ramParts = [];
          const label = config.ram.label || 'RAM';
          if (config.ram.showTotal) ramParts.push(`总量：${memTotal.toFixed(2)} GB`);
          if (config.ram.showUsed) ramParts.push(`已用：${memUsed.toFixed(2)} GB`);
          if (config.ram.showPercent) ramParts.push(`使用率：${memPercent}%`);
          parts.push(`**${label}**
\`\`\`
${ramParts.join('\n')}
\`\`\``);
        }

        if (showGpu && config.gpu.enabled) {
          const label = config.gpu.label || 'GPU';
          parts.push(`**${label}**
\`\`\`
${gpuInfo}
\`\`\``);
        }

        const title = hasOption ? `# ${config.global.titlePartial}` : `# ${config.global.title}`;
        const content = `${title}\n\n${parts.join('\n\n')}`.trim();

        // 发送
        const payload = {
          msg_id: session.messageId,
          msg_type: 2,
          markdown: { content }
        };
        if (session.isDirect) {
          await session.bot.internal.sendPrivateMessage(session.channelId, payload);
        } else {
          await session.bot.internal.sendMessage(session.channelId, payload);
        }
      } catch (error) {
        await session.send(`获取信息失败：${error.message}`);
      }
    });
};