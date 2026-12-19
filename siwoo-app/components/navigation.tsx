"use client";
import { useState } from "react";
export default function Navigation() {
  const [open,setOpen]=useState(false);
  return <><button className="menu-button" aria-expanded={open} aria-controls="site-nav" onClick={()=>setOpen(!open)}>{open?"메뉴 닫기":"메뉴"}</button><nav id="site-nav" className={open?"nav-links open":"nav-links"} aria-label="주요 메뉴"><a href="#intro" onClick={()=>setOpen(false)}>소개</a><a href="#award" onClick={()=>setOpen(false)}>수상</a><a href="#work" onClick={()=>setOpen(false)}>작품</a><a href="#interest" onClick={()=>setOpen(false)}>활동</a></nav></>;
}
