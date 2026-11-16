CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() = _user_id AND EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
$$;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;

CREATE POLICY "Administrators can review profiles" ON public.profiles FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Administrators can review role assignments" ON public.user_roles FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Administrators manage role assignments" ON public.user_roles FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.content_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content_type text NOT NULL CHECK (content_type IN ('problem', 'idea', 'solution')),
  content_id text NOT NULL,
  direction smallint NOT NULL CHECK (direction IN (-1, 1)),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, content_type, content_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.content_votes TO authenticated;
GRANT ALL ON public.content_votes TO service_role;
ALTER TABLE public.content_votes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Voters read and manage their own votes" ON public.content_votes FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.content_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content_type text NOT NULL CHECK (content_type IN ('problem', 'idea', 'solution')),
  content_id text NOT NULL,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'hidden')),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.content_comments TO authenticated;
GRANT SELECT ON public.content_comments TO anon;
GRANT ALL ON public.content_comments TO service_role;
ALTER TABLE public.content_comments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public comments are visible and authors see their own" ON public.content_comments FOR SELECT TO anon, authenticated USING (status = 'approved' OR owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Signed-in users add comments" ON public.content_comments FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid() AND status = 'approved');
CREATE POLICY "Authors and admins moderate comments" ON public.content_comments FOR UPDATE TO authenticated USING (owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin')) WITH CHECK (owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Authors and admins remove comments" ON public.content_comments FOR DELETE TO authenticated USING (owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE INDEX content_comments_target_created_idx ON public.content_comments (content_type, content_id, created_at DESC) WHERE status = 'approved';

CREATE TABLE public.content_bookmarks (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content_type text NOT NULL CHECK (content_type IN ('problem', 'idea', 'solution')),
  content_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, content_type, content_id)
);
GRANT SELECT, INSERT, DELETE ON public.content_bookmarks TO authenticated;
GRANT ALL ON public.content_bookmarks TO service_role;
ALTER TABLE public.content_bookmarks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage their own bookmarks" ON public.content_bookmarks FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.content_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content_type text NOT NULL CHECK (content_type IN ('problem', 'idea', 'solution', 'comment')),
  content_id text NOT NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'resolved', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.content_reports TO authenticated;
GRANT ALL ON public.content_reports TO service_role;
ALTER TABLE public.content_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Reporters see their own and admins see all reports" ON public.content_reports FOR SELECT TO authenticated USING (reporter_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Signed-in users report content" ON public.content_reports FOR INSERT TO authenticated WITH CHECK (reporter_id = auth.uid() AND status = 'pending');
CREATE POLICY "Only admins resolve reports" ON public.content_reports FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.investor_interests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  investor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  idea_id uuid NOT NULL REFERENCES public.ideas(id) ON DELETE CASCADE,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (investor_id, idea_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.investor_interests TO authenticated;
GRANT ALL ON public.investor_interests TO service_role;
ALTER TABLE public.investor_interests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Investors and idea owners see interest" ON public.investor_interests FOR SELECT TO authenticated USING (investor_id = auth.uid() OR EXISTS (SELECT 1 FROM public.ideas WHERE id = idea_id AND owner_id = auth.uid()));
CREATE POLICY "Investors express interest in approved ideas" ON public.investor_interests FOR INSERT TO authenticated WITH CHECK (investor_id = auth.uid() AND public.has_role(auth.uid(), 'investor') AND EXISTS (SELECT 1 FROM public.ideas WHERE id = idea_id AND status = 'approved'));
CREATE POLICY "Investors update their own interest" ON public.investor_interests FOR UPDATE TO authenticated USING (investor_id = auth.uid()) WITH CHECK (investor_id = auth.uid());
CREATE POLICY "Investors remove their own interest" ON public.investor_interests FOR DELETE TO authenticated USING (investor_id = auth.uid());

CREATE TABLE public.assistant_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'New conversation',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assistant_threads TO authenticated;
GRANT ALL ON public.assistant_threads TO service_role;
ALTER TABLE public.assistant_threads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage only their assistant threads" ON public.assistant_threads FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.assistant_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES public.assistant_threads(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.assistant_messages TO authenticated;
GRANT ALL ON public.assistant_messages TO service_role;
ALTER TABLE public.assistant_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read their own assistant messages" ON public.assistant_messages FOR SELECT TO authenticated USING (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.assistant_threads WHERE id = thread_id AND user_id = auth.uid()));
CREATE POLICY "Users add their own prompts" ON public.assistant_messages FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND role = 'user' AND EXISTS (SELECT 1 FROM public.assistant_threads WHERE id = thread_id AND user_id = auth.uid()));
CREATE POLICY "Users remove their own assistant messages" ON public.assistant_messages FOR DELETE TO authenticated USING (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.assistant_threads WHERE id = thread_id AND user_id = auth.uid()));

CREATE OR REPLACE FUNCTION public.get_content_vote_counts(_content_type text, _content_id text)
RETURNS TABLE(upvotes bigint, downvotes bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*) FILTER (WHERE direction = 1), count(*) FILTER (WHERE direction = -1)
  FROM public.content_votes
  WHERE content_type = _content_type AND content_id = _content_id
    AND ((content_type = 'idea' AND EXISTS (SELECT 1 FROM public.ideas WHERE id::text = _content_id AND status = 'approved'))
      OR (content_type = 'solution' AND EXISTS (SELECT 1 FROM public.solutions WHERE id::text = _content_id AND status = 'approved'))
      OR (content_type = 'problem' AND EXISTS (SELECT 1 FROM public.problems WHERE id = _content_id AND status = 'approved')));
$$;
GRANT EXECUTE ON FUNCTION public.get_content_vote_counts(text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_profile_for_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data ->> 'name', NEW.raw_user_meta_data ->> 'full_name', ''))
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user')
  ON CONFLICT (user_id, role) DO NOTHING;
  RETURN NEW;
END;
$$;

ALTER PUBLICATION supabase_realtime ADD TABLE public.ideas;
ALTER PUBLICATION supabase_realtime ADD TABLE public.solutions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.content_comments;