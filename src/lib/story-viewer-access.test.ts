import { expect, test } from "vitest";
import postgres from "postgres";

test.skipIf(!process.env['SUPABASE_DB_URL'])("installed story viewer contracts preserve unique private views, deletion and authorization", async () => {
  const sql=postgres(process.env['SUPABASE_DB_URL'] ?? "",{max:1,prepare:false});
  try {
    await sql.begin(async tx=> {
      for(const table of ['profiles','stories','story_media','story_views','close_friends','story_compositions']) await tx.unsafe(`CREATE TEMP TABLE ${table} (LIKE public.${table} INCLUDING ALL) ON COMMIT DROP`);
      const a='11111111-1111-4111-8111-111111111134',b='22222222-2222-4222-8222-222222222234',c='33333333-3333-4333-8333-333333333334',id='44444444-4444-4444-8444-444444444434',second='55555555-5555-4555-8555-555555555534';
      for(const [i,user] of [a,b,c].entries()) await tx`INSERT INTO pg_temp.profiles(id,username,display_name,role) VALUES(${user},${'qa34_'+i},'QA34','freestyler')`;
      await tx`INSERT INTO pg_temp.close_friends(owner_id,member_id) VALUES(${a},${b})`;
      const functions=await tx<{proname:string;prosrc:string;prolang:string}[]>`SELECT proname,prosrc,l.lanname as prolang FROM pg_proc p JOIN pg_namespace n ON p.pronamespace=n.oid JOIN pg_language l ON l.oid=p.prolang WHERE n.nspname='public' AND proname IN ('can_view_story','record_story_view','delete_story','story_viewers')`;
      const signatures:Record<string,string>={can_view_story:'_id uuid',record_story_view:'_id uuid',delete_story:'_id uuid',story_viewers:'_id uuid,_offset integer DEFAULT 0'};
      const returns:Record<string,string>={can_view_story:'boolean',record_story_view:'timestamptz',delete_story:'boolean',story_viewers:'jsonb'};
      for(const f of functions) {
        const body=f.prosrc.replaceAll('auth.uid()',"nullif(current_setting('qa34.actor',true),'')::uuid").replaceAll('public.','pg_temp.');
        await tx.unsafe(`CREATE FUNCTION pg_temp.${f.proname}(${signatures[f.proname]}) RETURNS ${returns[f.proname]} LANGUAGE ${f.prolang} AS $fn$ ${body} $fn$`);
      }
      for(const story of [id,second]) {
        await tx`INSERT INTO pg_temp.stories(id,owner_id,audience,state,published_at,expires_at,kind,mime) VALUES(${story},${a},'close_friends','published',now(),now()+interval '24 hours','photo','image/jpeg')`;
        await tx`INSERT INTO pg_temp.story_media(story_id,variant,path,ready) VALUES(${story},'original',${a+'/'+story+'.jpg'},true)`;
        await tx`INSERT INTO pg_temp.story_compositions(story_id,composition) VALUES(${story},'{"overlays":[],"beat":null}'::jsonb)`;
      }
      const actor=async(user:string)=>{await tx`SELECT set_config('qa34.actor',${user},true)`;};
      const view=async(story:string)=>await tx`SELECT pg_temp.record_story_view(${story}::uuid)`;
      await actor(b);await view(id);await view(id);
      expect((await tx`SELECT * FROM pg_temp.story_views WHERE story_id=${id} AND viewer_id=${b}`)).toHaveLength(1);
      expect((await tx`SELECT * FROM pg_temp.story_views WHERE story_id=${second}`)).toHaveLength(0);
      const denied=async(query:()=>Promise<unknown>)=> {
        let rejected=false;
        try{await tx.savepoint(async()=>query());}catch{rejected=true;}
        expect(rejected).toBe(true);
      };
      await actor(c);await denied(()=>view(id));await denied(()=>tx`SELECT pg_temp.delete_story(${id}::uuid)`);await denied(()=>tx`SELECT pg_temp.story_viewers(${id}::uuid)`);
      const compositionPolicy = (await tx<{qual:string}[]>`SELECT qual FROM pg_policies WHERE schemaname='public' AND tablename='story_compositions'`)[0]?.qual.replaceAll('can_view_story(', 'pg_temp.can_view_story(');
      if (!compositionPolicy) throw new Error('Missing story composition policy');
      expect(await tx.unsafe(`SELECT * FROM pg_temp.story_compositions WHERE (${compositionPolicy})`)).toHaveLength(0);
      await actor(b);await denied(()=>tx`SELECT pg_temp.story_viewers(${id}::uuid)`);
      expect(await tx.unsafe(`SELECT * FROM pg_temp.story_compositions WHERE (${compositionPolicy})`)).toHaveLength(2);
      await actor(a);await view(id);
      const counts=await tx<{j:{total:number;items:unknown[]}}[]>`SELECT pg_temp.story_viewers(${id}::uuid) j`;
      expect(counts[0]?.j.total).toBe(1);expect(counts[0]?.j.items).toHaveLength(1);
      const policies=await tx<{qual:string}[]>`SELECT qual FROM pg_policies WHERE schemaname='public' AND tablename='story_views'`;
      const predicate=policies[0]?.qual.replaceAll('auth.uid()',"nullif(current_setting('qa34.actor',true),'')::uuid").replaceAll('public.','pg_temp.').replaceAll('can_view_story(', 'pg_temp.can_view_story(');
      if(!predicate)throw new Error('Missing private-view policy');
      for(const user of [a,b,c]) {
        await actor(user);
        const visible=await tx.unsafe(`SELECT * FROM pg_temp.story_views WHERE (${predicate})`);
        expect(visible.length).toBe(user===a?2:user===b?1:0);
      }
      await actor(a);
      await tx`DELETE FROM pg_temp.close_friends WHERE owner_id=${a} AND member_id=${b}`;
      await actor(b);await denied(()=>view(id));
      expect(await tx.unsafe(`SELECT * FROM pg_temp.story_compositions WHERE (${compositionPolicy})`)).toHaveLength(0);
      await actor(a);await tx`SELECT pg_temp.delete_story(${id}::uuid)`;await tx`SELECT pg_temp.delete_story(${id}::uuid)`;
      expect((await tx<{ok:boolean}[]>`SELECT pg_temp.can_view_story(${id}::uuid) ok`)[0]?.ok).toBe(false);
      expect((await tx<{ok:boolean}[]>`SELECT pg_temp.can_view_story(${second}::uuid) ok`)[0]?.ok).toBe(true);
      await tx`UPDATE pg_temp.stories SET expires_at=now() WHERE id=${second}`;
      await denied(()=>view(second));
      expect(policies).toHaveLength(1);
      const grants=await tx<{privilege_type:string}[]>`SELECT x.privilege_type FROM pg_class t JOIN pg_namespace n ON n.oid=t.relnamespace CROSS JOIN LATERAL aclexplode(t.relacl) x JOIN pg_roles r ON r.oid=x.grantee WHERE n.nspname='public' AND t.relname='story_views' AND r.rolname='authenticated'`;
      expect(grants.map(g=>g.privilege_type)).toEqual(['SELECT']);
      throw new Error('QA34_ROLLBACK');
    }).catch(e=>{if(!(e instanceof Error)||e.message!=='QA34_ROLLBACK')throw e;});
  } finally {await sql.end();}
},30000);