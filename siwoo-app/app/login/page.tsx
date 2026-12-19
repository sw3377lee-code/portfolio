import Link from "next/link";
import { login } from "./actions";
export default async function Login({ searchParams }: { searchParams:Promise<{error?:string}> }) {
  const {error} = await searchParams;
  return <main className="auth-wrap"><Link href="/">← 포트폴리오로 돌아가기</Link><div className="auth-card"><span className="eyebrow">ADMIN</span><h1>관리자 로그인</h1><p>관리자 계정으로 로그인해 주세요.</p>{error && <p className="form-error" role="alert">{error==="admin"?"이 계정에는 관리자 권한이 없습니다.":"이메일 또는 비밀번호를 확인해 주세요."}</p>}<form action={login}><label>이메일<input type="email" name="email" autoComplete="username" required /></label><label>비밀번호<input type="password" name="password" autoComplete="current-password" required /></label><button type="submit">로그인</button></form></div></main>;
}
