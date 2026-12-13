// 品牌资源的唯一来源是仓库根目录的 assets/brand；用 new URL 引用，由打包器处理成带哈希的资源（不需要模块声明）
const markMono = new URL("../../../../assets/brand/huhu-mark-mono.svg", import.meta.url).href;

/** 单色虎虎猫头：深色模式下反相成浅色（用 <img>：file:// 页面里 CSS mask 引用本地图片会因跨源被拒绝，打包后会变成实心色块）。 */
export function BrandMark({ className }: { className: string }) {
  return (
    <span className={className} aria-hidden>
      <img className="shell-mono-mark" src={markMono} alt="" draggable={false} />
    </span>
  );
}
