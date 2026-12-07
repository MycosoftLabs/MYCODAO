import "../../public/assets/mycodao/wf/css/mycodao.webflow.shared.7f80e7de8.css";
import "../../public/assets/mycodao/wf/css/mycodao-global-styles.css";
import WebflowRuntime from "@/components/wf/WebflowRuntime";
import WfFooter from "@/components/wf/WfFooter";
import WfNavbar from "@/components/wf/WfNavbar";
import { WF_FAVICON, WF_WEBCLIP } from "@/components/wf/assets";

export const metadata = {
  icons: { icon: WF_FAVICON, shortcut: WF_FAVICON, apple: WF_WEBCLIP },
};

const WF_MOD_SCRIPT =
  '!function(o,c){var n=c.documentElement,t=" w-mod-";n.className+=t+"js",("ontouchstart"in o||o.DocumentTouch&&c instanceof DocumentTouch)&&(n.className+=t+"touch")}(window,document);';

/** Public marketing shell: the self-hosted Webflow port of mycodao.com. */
export default function MarketingLayout({ children }) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: WF_MOD_SCRIPT }} />
      <div className="page-wrapper">
        <WfNavbar />
        <main className="main-wrapper">
          {children}
          <WfFooter />
        </main>
      </div>
      <WebflowRuntime />
    </>
  );
}
