CREATE OR REPLACE FUNCTION public.topic3_protocol_enabled(_key text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT COALESCE((SELECT value -> _key = 'true'::jsonb FROM public.system_settings WHERE key = 'owner_protocols'), false) $$;
REVOKE ALL ON FUNCTION public.topic3_protocol_enabled(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.topic3_protocol_enabled(text) TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.topic3_set_protocol(_key text, _enabled boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ BEGIN
IF auth.uid() IS NULL OR NOT public.is_owner(auth.uid()) THEN RAISE EXCEPTION 'Owner access required'; END IF;
IF _key NOT IN ('lockdown','registration_freeze','mute_groups','broadcast_freeze') THEN RAISE EXCEPTION 'Unknown emergency control'; END IF;
INSERT INTO public.system_settings(key,value) VALUES ('owner_protocols', jsonb_build_object(_key,_enabled)) ON CONFLICT(key) DO UPDATE SET value = public.system_settings.value || jsonb_build_object(_key,_enabled), updated_at = now();
END $$;
REVOKE ALL ON FUNCTION public.topic3_set_protocol(text,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.topic3_set_protocol(text,boolean) TO authenticated;
CREATE OR REPLACE FUNCTION public.topic3_guard_protocols() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ BEGIN
IF TG_TABLE_NAME = 'chats' THEN
 IF TG_OP = 'INSERT' AND NEW.is_group AND public.topic3_protocol_enabled('lockdown') AND NOT COALESCE(public.is_owner(auth.uid()),false) THEN RAISE EXCEPTION 'New groups are temporarily paused by the Owner'; END IF;
 IF TG_OP = 'UPDATE' AND OLD.is_group AND (NEW.id IS DISTINCT FROM OLD.id OR NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.is_group IS DISTINCT FROM OLD.is_group OR NEW.created_at IS DISTINCT FROM OLD.created_at) THEN RAISE EXCEPTION 'Group identity and ownership cannot be changed'; END IF;
ELSIF TG_TABLE_NAME = 'profiles' THEN
 IF NOT NEW.is_system AND (public.topic3_protocol_enabled('lockdown') OR public.topic3_protocol_enabled('registration_freeze')) AND NOT COALESCE(public.is_owner(NEW.id),false) THEN RAISE EXCEPTION 'New registrations are temporarily paused by the Owner'; END IF;
ELSIF TG_TABLE_NAME = 'messages' THEN
 IF public.topic3_protocol_enabled('mute_groups') AND EXISTS(SELECT 1 FROM public.chats WHERE id=NEW.chat_id AND is_group) AND NOT public.is_owner(NEW.sender_id) THEN RAISE EXCEPTION 'Group messages are temporarily paused by the Owner'; END IF;
ELSIF TG_TABLE_NAME = 'announcements' THEN
 IF public.topic3_protocol_enabled('broadcast_freeze') THEN RAISE EXCEPTION 'Broadcasts are temporarily paused by the Owner'; END IF;
END IF;
RETURN NEW;
END $$;
CREATE TRIGGER topic3_chat_protocol_guard BEFORE INSERT OR UPDATE ON public.chats FOR EACH ROW EXECUTE FUNCTION public.topic3_guard_protocols();
CREATE TRIGGER topic3_registration_guard BEFORE INSERT ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.topic3_guard_protocols();
CREATE TRIGGER topic3_message_protocol_guard BEFORE INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.topic3_guard_protocols();
CREATE TRIGGER topic3_broadcast_protocol_guard BEFORE INSERT ON public.announcements FOR EACH ROW EXECUTE FUNCTION public.topic3_guard_protocols();