import React, { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  BarChart3,
  BookOpen,
  Boxes,
  Download,
  Gauge,
  HelpCircle,
  Languages,
  LineChart,
  MousePointer2,
  Play,
  RotateCcw,
  Save,
  Settings2,
  Sparkles,
  X
} from 'lucide-react';

interface HelpGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  contentsLabel: string;
  closeLabel: string;
  supportsHover?: boolean;
}

interface HelpSection {
  id: string;
  title: string;
  icon: React.ReactNode;
  body: React.ReactNode;
}

const NoteBox: React.FC<{ children: React.ReactNode; tone?: 'info' | 'warning' }> = ({ children, tone = 'info' }) => {
  const classes = tone === 'warning'
    ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-100'
    : 'border-sciblue-200 bg-sciblue-50 text-sciblue-900 dark:border-sciblue-900/50 dark:bg-sciblue-950/20 dark:text-sciblue-100';

  return (
    <div className={`rounded-panel border px-4 py-3 text-sm leading-7 ${classes}`}>
      {children}
    </div>
  );
};

const NumberedList: React.FC<{ items: string[] }> = ({ items }) => (
  <ol className="space-y-3">
    {items.map((item, index) => (
      <li key={item} className="flex gap-3 text-sm leading-7 text-slate-700 dark:text-slate-300">
        <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white dark:bg-slate-100 dark:text-slate-900">
          {index + 1}
        </span>
        <span>{item}</span>
      </li>
    ))}
  </ol>
);

const BulletList: React.FC<{ items: React.ReactNode[] }> = ({ items }) => (
  <ul className="space-y-3">
    {items.map((item, index) => (
      <li key={index} className="flex gap-3 text-sm leading-7 text-slate-700 dark:text-slate-300">
        <span className="mt-[0.7rem] h-1.5 w-1.5 shrink-0 rounded-full bg-sciblue-500" />
        <span>{item}</span>
      </li>
    ))}
  </ul>
);

const HelpGuideModal: React.FC<HelpGuideModalProps> = ({
  isOpen,
  onClose,
  title,
  contentsLabel,
  closeLabel,
  supportsHover = true
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousOverflowRef = useRef<string>('');

  const sections: HelpSection[] = useMemo(() => [
    {
      id: 'quick-start',
      title: '快速开始',
      icon: <Play size={18} />,
      body: (
        <div className="space-y-5">
          <NumberedList
            items={[
              '打开网页后先观察左侧设置栏。如果设置栏收起，可以点击左上角的侧栏按钮展开参数与预设区域。',
              '选择一个系统预设或自己修改粒子数、粒子半径、容器边长、平衡时间和统计时长。',
              '参数确认后点击重置，让粒子按当前参数重新初始化。修改参数后必须重置，旧轨迹不会自动代表新参数。',
              '点击开始进入模拟。平衡阶段先让系统热化，统计阶段再采集温度、压强、速率分布和能量分布。',
              '运行中可以暂停观察当前状态，也可以继续运行到统计结束。最终结果会在下方分析面板中汇总。'
            ]}
          />
          <NoteBox>
            这个帮助界面不会重置模拟，也不会暂停正在运行的计算。关闭帮助后，主页面会回到打开前的状态。
          </NoteBox>
        </div>
      )
    },
    {
      id: 'parameters',
      title: '参数说明',
      icon: <Settings2 size={18} />,
      body: (
        <div className="space-y-5">
          <BulletList
            items={[
              <><strong>N</strong> 是粒子数。粒子越多，统计曲线越平滑，但计算量也越大。</>,
              <><strong>r</strong> 是硬球半径。半径越大，粒子占据体积越高，碰撞更频繁；如果半径过大且粒子太多，初始化会更困难。</>,
              <><strong>L</strong> 是立方容器边长。体积为 <span className="font-data">L^3</span>，容器越小，粒子与壁碰撞越频繁。</>,
              <><strong>平衡时间</strong> 用于等待系统接近热平衡。平衡阶段的数据只用于演化，不进入最终统计平均。</>,
              <><strong>统计时长</strong> 决定正式采样窗口长度。时间越长，平均压强和分布曲线通常越稳定。</>
            ]}
          />
          <NoteBox tone="warning">
            修改任何物理参数后，请先点击重置再开始。直接继续运行会把旧参数下的粒子位置、速度和统计窗口混入新实验。
          </NoteBox>
        </div>
      )
    },
    {
      id: 'view',
      title: '三维视图',
      icon: <MousePointer2 size={18} />,
      body: (
        <div className="space-y-5">
          <BulletList
            items={[
              '拖动画布可以旋转容器视角，用于观察粒子在三维空间中的运动和碰撞。',
              '滚轮或触控缩放可以拉近或拉远视图，便于查看局部粒子或整体容器。',
              '在支持的设备上，可通过平移手势移动视角中心。视角变化只影响观察，不改变模拟数据。',
              '如果界面提示交互已锁定，需要先退出或解锁三维交互，再操作帮助、语言、主题等浮动按钮。',
              '重置视角只恢复摄像机位置，不会重置粒子、统计进度或实验参数。'
            ]}
          />
        </div>
      )
    },
    {
      id: 'stats-pressure',
      title: '实时统计与真实压强',
      icon: <Gauge size={18} />,
      body: (
        <div className="space-y-5">
          <BulletList
            items={[
              '温度来自粒子平均动能，反映当前速度分布对应的热运动强度。',
              '平均速率是所有粒子速率的算术平均，均方根速率对高速粒子更敏感。',
              '阶段进度会显示当前处于待机、平衡、统计或完成阶段，并给出对应阶段的进度。',
              <>主界面的压强是<strong>真实壁碰动量通量压强</strong>：粒子撞击六个容器壁时，程序累计壁面法向动量变化，并按采样时间和总壁面积换算。</>,
              <>计算形式为 <span className="font-data">P = ΣΔp_wall / (6L²Δt)</span>。单次弹性反射的壁面动量贡献为 <span className="font-data">2m|v_normal|</span>。</>,
              <><span className="font-data">NkT/V</span> 只作为理想气体理论参考，不再作为主压强显示值。短时间内无壁碰时压强可以为 0，长时间统计后才会逐步接近理论参考。</>
            ]}
          />
          <NoteBox>
            因为压强来自离散碰撞统计，所以它会比直接公式计算更有波动。增大粒子数或延长统计时长，可以得到更稳定的平均值。
          </NoteBox>
        </div>
      )
    },
    {
      id: 'charts-results',
      title: '图表与结果',
      icon: <LineChart size={18} />,
      body: (
        <div className="space-y-5">
          <BulletList
            items={[
              '速率分布图展示粒子速率的统计直方图，并可与 Maxwell 分布趋势进行比较。',
              '能量分布图展示粒子动能分布，适合观察热平衡后的能量统计形态。',
              '半对数图把能量分布转换到对数坐标，更容易判断高能尾部是否接近理论直线趋势。',
              '温度误差图用于观察模拟温度与目标热平衡温度之间的偏差变化。',
              '总能量曲线可辅助判断数值积分和碰撞处理是否保持合理稳定。',
              '最终分析面板只在统计数据足够后更有参考价值；统计刚开始时，曲线和误差可能还不稳定。'
            ]}
          />
        </div>
      )
    },
    {
      id: 'presets',
      title: '预设与保存',
      icon: <Save size={18} />,
      body: (
        <div className="space-y-5">
          <BulletList
            items={[
              '系统预设适合快速进入不同粒子密度和容器尺度的示例实验。',
              '新建预设会保存当前参数组合，方便以后重复同一实验设置。',
              '载入预设后仍建议检查参数，并在开始前点击重置，确保粒子按该预设重新生成。',
              '自定义预设可以重命名或删除；系统预设通常作为参考模板保留。',
              '设为启动默认后，下次打开网页会优先使用该参数组合。'
            ]}
          />
        </div>
      )
    },
    {
      id: 'app-tools',
      title: '主题、语言与导出',
      icon: <Download size={18} />,
      body: (
        <div className="space-y-5">
          <BulletList
            items={[
              '右上角的主题按钮可在浅色和深色界面之间切换，不影响模拟状态。',
              '语言按钮会切换界面标签。帮助正文固定使用简体中文，方便保持物理说明的一致性。',
              '页脚的 PDF 报告入口会打开项目报告查看器，适合阅读更完整的理论背景。',
              '在支持 PWA 的浏览器中，可以把网页安装为桌面或移动端应用，便于离线或全屏使用。',
              'Android 设备可能显示 APK 下载入口；安装前请确认来源就是本项目页面。'
            ]}
          />
        </div>
      )
    },
    {
      id: 'faq',
      title: '常见问题',
      icon: <HelpCircle size={18} />,
      body: (
        <div className="space-y-5">
          <div className="space-y-4">
            {[
              ['为什么刚开始压强是 0 或剧烈波动？', '壁碰压强需要粒子真实撞到容器壁才产生样本。刚开始样本少，短时间无壁碰或单次高速撞击都会让瞬时值波动，这是正常现象。'],
              ['为什么改了参数后提示需要重置？', '粒子位置、速度和统计窗口都属于当前参数下的实验状态。修改 N、r、L 或时间设置后继续运行，会让结果失去明确物理含义。'],
              ['粒子数越多越好吗？', '粒子数越多统计越稳定，但渲染和碰撞计算成本也更高。课堂演示可先用中等粒子数，正式对比再增加 N 和统计时长。'],
              ['图表和最终分析什么时候可信？', '至少应完成平衡阶段，并进入统计阶段一段时间后再比较。统计阶段越长，分布和平均量越接近理论预期。'],
              ['帮助界面会影响实验吗？', '不会。目录滚动、关闭按钮、Esc 和背景点击都只控制帮助层，不改动模拟参数或统计数据。']
            ].map(([question, answer]) => (
              <div key={question} className="rounded-panel border border-slate-200 bg-white px-4 py-4 dark:border-slate-800 dark:bg-slate-950/70">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{question}</h3>
                <p className="mt-2 text-sm leading-7 text-slate-600 dark:text-slate-300">{answer}</p>
              </div>
            ))}
          </div>
        </div>
      )
    }
  ], []);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    previousOverflowRef.current = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    window.setTimeout(() => closeButtonRef.current?.focus(), 0);

    return () => {
      document.body.style.overflow = previousOverflowRef.current;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const scrollToSection = (id: string) => {
    const container = scrollRef.current;
    const target = container?.querySelector<HTMLElement>(`#${id}`);
    if (!container || !target) return;

    const offset = target.offsetTop - 16;
    container.scrollTo({
      top: Math.max(offset, 0),
      behavior: 'smooth'
    });
  };

  const hoverClass = supportsHover
    ? 'hover:border-sciblue-300 hover:bg-sciblue-50 hover:text-sciblue-700 dark:hover:border-sciblue-700 dark:hover:bg-sciblue-950/30 dark:hover:text-sciblue-200'
    : '';

  return createPortal(
    <div className="fixed inset-0 z-[200] overflow-hidden text-slate-900 dark:text-slate-100">
      <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={onClose} />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-guide-title"
        className="absolute inset-0 flex flex-col bg-slate-50 shadow-2xl dark:bg-slate-950"
        style={{
          paddingTop: 'env(safe-area-inset-top)',
          paddingBottom: 'env(safe-area-inset-bottom)'
        }}
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur dark:border-slate-800 dark:bg-slate-950/95 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-panel bg-sciblue-500 text-white">
              <BookOpen size={19} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase text-sciblue-600 dark:text-sciblue-300">HSS Guide</p>
              <h2 id="help-guide-title" className="truncate text-lg font-bold tracking-tight sm:text-xl">
                {title}
              </h2>
            </div>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            title={closeLabel}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition-colors dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 ${supportsHover ? 'hover:border-rose-300 hover:text-rose-600 dark:hover:border-rose-700 dark:hover:text-rose-300' : ''}`}
          >
            <X size={18} />
            <span className="sr-only">{closeLabel}</span>
          </button>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="shrink-0 border-b border-slate-200 bg-white px-4 py-4 dark:border-slate-800 dark:bg-slate-950 lg:min-h-0 lg:border-b-0 lg:border-r lg:px-5">
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
              <BarChart3 size={15} />
              <span>{contentsLabel}</span>
            </div>
            <nav className="grid grid-cols-2 gap-2 lg:flex lg:flex-col">
              {sections.map((section) => (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => scrollToSection(section.id)}
                  className={`flex min-h-[44px] w-full min-w-0 items-center gap-2 rounded-panel border border-slate-200 bg-slate-50 px-3 py-2 text-left text-sm font-medium text-slate-700 transition-colors dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 ${hoverClass}`}
                >
                  <span className="text-sciblue-600 dark:text-sciblue-300">{section.icon}</span>
                  <span className="min-w-0 whitespace-normal break-words">{section.title}</span>
                </button>
              ))}
            </nav>
          </aside>

          <main ref={scrollRef} className="min-h-0 overflow-y-auto scroll-smooth px-4 py-5 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-4xl space-y-6 pb-10">
              <div className="rounded-panel border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/80 sm:p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase text-sciblue-600 dark:text-sciblue-300">Hard Sphere Simulation</p>
                    <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl">
                      硬球分子动力学模拟操作说明
                    </h1>
                  </div>
                  <div className="flex gap-2 text-slate-500 dark:text-slate-400">
                    <Boxes size={20} />
                    <Languages size={20} />
                    <Sparkles size={20} />
                  </div>
                </div>
                <p className="mt-4 text-sm leading-7 text-slate-600 dark:text-slate-300">
                  本说明面向主页面的硬球分子动力学实验，帮助你完成参数设置、三维观察、真实壁碰压强读取、统计图表分析、预设保存和报告导出。
                </p>
              </div>

              {sections.map((section) => (
                <article
                  key={section.id}
                  id={section.id}
                  className="scroll-mt-4 rounded-panel border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/80 sm:p-6"
                >
                  <div className="mb-5 flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-panel bg-sciblue-500/10 text-sciblue-600 dark:text-sciblue-300">
                      {section.icon}
                    </div>
                    <h2 className="text-xl font-bold tracking-tight text-slate-950 dark:text-white">{section.title}</h2>
                  </div>
                  {section.body}
                </article>
              ))}

              <div className="flex items-center gap-3 rounded-panel border border-slate-200 bg-white px-5 py-4 text-sm leading-7 text-slate-600 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-300">
                <RotateCcw size={18} className="shrink-0 text-sciblue-500" />
                <span>完成一次参数修改后，推荐流程是：重置、开始、等待平衡、采集统计、再阅读图表和最终分析。</span>
              </div>
            </div>
          </main>
        </div>
      </section>
    </div>,
    document.body
  );
};

export default HelpGuideModal;
