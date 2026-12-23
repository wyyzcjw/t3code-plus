// TPlus Code app icon (own branding), whatever this build's channel.
import appIconUrl from "../../../../assets/codeplus/icon-192x192.png";

export function T3AppIcon(props: { readonly className?: string }) {
  return <img src={appIconUrl} alt="" className={props.className} />;
}
