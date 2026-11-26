import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { CastMember, StreamMirror, Title } from "./catalog";

export const catalogQuery = queryOptions({
  queryKey: ["catalog"],
  staleTime: 60_000,
  queryFn: async () => {
    const [t, s] = await Promise.all([
      supabase.from("titles").select("id,slug,title,synopsis,year,runtime_minutes,language,origin_country,categories,media_type,poster_url,backdrop_url,video_url,trailer_url,rating,featured,locked,source_provider").order("featured", { ascending: false }).order("rating", { ascending: false }).limit(1000),
      supabase.from("platform_settings").select("value").eq("key", "platform").maybeSingle(),
    ]);
    if (t.error) throw new Error(t.error.message);
    const settings = (s.data?.value ?? {}) as { siteName?: string; tagline?: string };
    return { titles: (t.data ?? []).map((r) => ({ ...r, rating: Number(r.rating) })) as Title[], settings };
  },
});

export const titleDetailQuery = (slug: string) =>
  queryOptions({
    queryKey: ["title", slug],
    staleTime: 60_000,
    queryFn: async () => {
      const { data: title, error } = await supabase.from("titles").select("*").eq("slug", slug).maybeSingle();
      if (error) throw new Error(error.message);
      if (!title) return null;
      const [cast, mirrors] = await Promise.all([
        supabase.from("cast_members").select("*").eq("title_id", title.id),
        supabase.from("stream_mirrors").select("*").eq("title_id", title.id).order("priority"),
      ]);
      return {
        title: { ...title, rating: Number(title.rating) } as Title,
        cast: (cast.data ?? []) as CastMember[],
        mirrors: (mirrors.data ?? []) as StreamMirror[],
      };
    },
  });
