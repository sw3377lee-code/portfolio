do $$
begin
  if not exists (select 1 from public.portfolio_profile where id=1) then
    insert into public.portfolio_profile (id,site_title,headline,introduction,keywords) values (1,'시우의 포트폴리오','게임을 좋아하고, 새로운 도전을 즐기는 이시우입니다.','안녕하세요. 초등학교 4학년(2026년 기준) 이시우입니다.',array['게임광','명령 대충 써서 채피티 노동시키는 사람']);
    insert into public.portfolio_entries (id,section,title,year,is_published,sort_order) values
    ('00000000-0000-4000-8000-000000000001','award','매일경제 은상',2024,true,1),
    ('00000000-0000-4000-8000-000000000002','award','비버챌린지 만점 2회',null,true,2),
    ('00000000-0000-4000-8000-000000000003','award','불조심 어린이 대회 전국 5등',null,true,3),
    ('00000000-0000-4000-8000-000000000004','certificate','COS Pro Python 3급',null,true,1),
    ('00000000-0000-4000-8000-000000000005','club','창의 생명 과학',null,true,1),
    ('00000000-0000-4000-8000-000000000006','club','음악 줄넘기',null,true,2),
    ('00000000-0000-4000-8000-000000000007','interest','게임',null,true,1)
    on conflict (id) do nothing;
  end if;
end $$;
