import EntryDetails from "@/components/entry-details";
import Link from "next/link";
import { createClient } from "@/src/lib/supabase/server";
import SignedImage from "@/components/signed-image";
import AdminEditor from "@/components/admin-editor";
import DeleteEntryButton from "@/components/delete-entry-button";
import Navigation from "@/components/navigation";
import EditPanel from "@/components/edit-panel";
import { logout } from "@/app/login/actions";

export const dynamic="force-dynamic";
const sections=[
 {id:"award",title:"수상 경력",en:"MY CHALLENGES",icon:"✦"},
 {id:"work",title:"작품",en:"MY WORKS",icon:"▧"},
 {id:"interest",title:"관심사 · 취미",en:"WHAT I LIKE",icon:"✳"},
 {id:"skill",title:"보유 기술",en:"MY SKILLS",icon:"✧"},
 {id:"certificate",title:"자격증",en:"CERTIFICATES",icon:"◇"},
 {id:"club",title:"동아리",en:"CLUBS",icon:"♧"},
 {id:"volunteer",title:"봉사활동",en:"VOLUNTEERING",icon:"♡"},
];
export default async function Home({searchParams}:{searchParams:Promise<{edit?:string}>}) {
  const wantEdit=(await searchParams).edit==="1";
  const db=await createClient();
  let editing=false;
  if(wantEdit){
    const {data}=await db.auth.getClaims();
    if(data?.claims?.sub){
      const admin=await db.from("portfolio_admins").select("user_id").eq("user_id",data.claims.sub).maybeSingle();
      editing=!!admin.data&&!admin.error;
    }
  }
  let query=db.from("portfolio_entries").select("id,section,title,description,subtitle,organization,result,start_date,end_date,hours,tags,external_url,year,is_published,updated_at").order("sort_order").order("created_at").order("id");
  if(!editing) query=query.eq("is_published",true);
  const [p,e,a]=await Promise.all([
    db.from("portfolio_profile").select("site_title,headline,introduction,keywords,updated_at,avatar_asset_id").eq("id",1).maybeSingle(),
    query,
    db.from("portfolio_assets").select("id,entry_id,object_path,original_name,mime_type,alt_text").order("sort_order").order("created_at").order("id"),
  ]);
  const profile=p.data,entries=e.data??[],assets=a.data??[];
  const failed=!!p.error||!!e.error||!!a.error||!profile;
  return <>
    {editing && <div className="admin-bar"><strong>관리자 편집 중</strong><Link href="/">방문자 화면 보기</Link><form action={logout}><button>로그아웃</button></form></div>}
    <header><div className="nav"><a className="brand" href="#intro"><span className="brandmark">S.</span> {profile?.site_title??"시우의 포트폴리오"}</a><Navigation/></div></header>
    <main>{failed||!profile?<div className="error"><h1>내용을 불러오지 못했어요</h1><p>연결을 확인하고 다시 시도해 주세요.</p><Link href="/">다시 시도</Link></div>:<>
      <section className="hero wrap" id="intro"><div><span className="eyebrow">HELLO, I&apos;M SIWOO ✦</span><h1>{profile.headline}</h1><p className="intro">{profile.introduction}</p><div className="keywords">{profile.keywords.map((keyword:string,i:number)=><span key={i}># {keyword}</span>)}</div><div className="actions"><a className="primary" href="#work">작품 보기</a><a className="secondary" href="#award">나의 도전 보기</a></div>{editing&&<EditPanel label="소개 수정"><AdminEditor scope="profile" profile={profile} entries={entries} assets={assets}/></EditPanel>}</div><div className="avatar"><span className="spark one" aria-hidden="true">✦</span>{profile.avatar_asset_id && assets.find(asset=>asset.id===profile.avatar_asset_id) ? <div className="avatar-inner avatar-photo"><SignedImage id={profile.avatar_asset_id} alt={assets.find(asset=>asset.id===profile.avatar_asset_id)?.alt_text?.trim()||"프로필 이미지"}/></div> : <div className="avatar-inner" role="img" aria-label="시우의 기본 아바타">S</div>}<span className="spark two" aria-hidden="true">✳</span><span className="avatar-label">SIWOO&apos;S WORLD</span></div></section>
      {sections.map(section=>{const items=entries.filter(entry=>entry.section===section.id);return <section className="section wrap" id={section.id} key={section.id}><div className="section-heading"><div><span className="eyebrow">{section.en}</span><h2>{section.title}</h2></div><span className="heading-star" aria-hidden="true">{section.icon}</span></div>{items.length?<div className="grid">{items.map(entry=>{const attached=assets.filter(asset=>asset.entry_id===entry.id);const images=attached.filter(asset=>asset.mime_type.startsWith("image/"));return <article className="card" key={entry.id}>{images.length?<div className={section.id==="work"?"work-image entry-gallery":"entry-image entry-gallery"}>{images.map((image,index)=><a key={image.id} href={"/api/media/"+image.id} target="_blank" rel="noopener noreferrer" aria-label={entry.title+" 이미지 "+(index+1)+" 크게 보기"}><SignedImage id={image.id} alt={image.alt_text.trim() || entry.title+" 이미지"}/></a>)}</div>:<span className="card-icon" aria-hidden="true">{section.icon}</span>}{entry.section!=="skill"&&entry.year!=null&&<span className="year">{entry.year}</span>}<h3>{section.id==="work"&&entry.is_published?<Link href={"/works/"+entry.id}>{entry.title}</Link>:entry.title}</h3>{editing&&!entry.is_published&&<p>비공개</p>}<EntryDetails entry={entry} assets={attached}/>{editing&&<DeleteEntryButton entry={{id:entry.id,title:entry.title,updated_at:entry.updated_at}}/>}</article>})}</div>:<div className="empty">새로운 기록을 준비하고 있어요 <span aria-hidden="true">✦</span></div>}{editing&&<EditPanel title={section.title} label={items.length?"수정 · 추가":"첫 항목 추가"}><AdminEditor scope={section.id} profile={profile} entries={entries} assets={assets}/></EditPanel>}</section>})}
    </>}</main><footer><div className="wrap footer"><span>© {profile?.site_title??"시우의 포트폴리오"}</span><Link href="/login">관리자 로그인</Link></div></footer>
  </>;
}
