"use client";
import { useEffect, useState } from "react";
export default function SignedImage({id,alt}:{id:string;alt:string}) {
  const [version,setVersion]=useState(0);
  useEffect(()=>{const timer=window.setInterval(()=>setVersion(v=>v+1),100000);return()=>window.clearInterval(timer);},[]);
  // The route checks RLS and creates a fresh, short-lived URL for each request.
  return <img src={"/api/media/"+id+"?v="+version} alt={alt} loading="lazy"/>;
}
