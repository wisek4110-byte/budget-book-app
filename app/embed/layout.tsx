import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "지출 위젯",
  robots: { index: false, follow: false },
};

// 화면이 그려지기 전에 테마를 정해 둔다. html의 color-scheme이 노션과 다르면
// 브라우저가 위젯 뒤를 흰색(또는 검정)으로 칠하므로, 첫 화면부터 맞춰야 깜빡임이 없다.
// 우선순위: 주소의 theme=light|dark > 위젯에서 고른 값(저장) > 기기 설정
const boot = `(function(){try{var d=document.documentElement,q=new URLSearchParams(location.search).get("theme"),s=null;try{s=localStorage.getItem("bb-embed-theme")}catch(e){}
var t=q==="light"||q==="dark"?q:s==="light"||s==="dark"?s:matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";d.classList.add("embed-doc");d.setAttribute("data-theme",t)}catch(e){}})()`;

export default function EmbedLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <style>{`html,body{background:transparent!important}`}</style>
      <script dangerouslySetInnerHTML={{ __html: boot }} />
      {children}
    </>
  );
}
