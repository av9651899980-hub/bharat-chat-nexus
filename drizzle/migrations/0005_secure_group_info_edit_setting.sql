ALTER TABLE public.chats ADD COLUMN IF NOT EXISTS only_admins_edit boolean NOT NULL DEFAULT true;

CREATE POLICY chats_update_members_when_open
ON public.chats
FOR UPDATE
TO authenticated
USING (
  is_group
  AND only_admins_edit = false
  AND public.is_chat_member(id, auth.uid())
)
WITH CHECK (
  is_group
  AND only_admins_edit = false
  AND public.is_chat_member(id, auth.uid())
);

CREATE OR REPLACE FUNCTION public.guard_group_info_updates()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE actor uuid := auth.uid();
BEGIN
  IF NOT NEW.is_group THEN
    RETURN NEW;
  END IF;

  IF actor IS NOT NULL AND public.is_owner(actor) THEN
    RETURN NEW;
  END IF;

  IF actor IS NOT NULL AND public.is_chat_admin(OLD.id, actor) THEN
    RETURN NEW;
  END IF;

  IF actor IS NULL OR OLD.only_admins_edit OR NOT public.is_chat_member(OLD.id, actor) THEN
    RAISE EXCEPTION 'Only group admins can edit group info';
  END IF;

  IF (to_jsonb(NEW) - ARRAY['name', 'description', 'avatar_url', 'updated_at'])
     IS DISTINCT FROM
     (to_jsonb(OLD) - ARRAY['name', 'description', 'avatar_url', 'updated_at']) THEN
    RAISE EXCEPTION 'Members can only edit the group name, description, and photo';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER guard_group_info_updates
BEFORE UPDATE ON public.chats
FOR EACH ROW
EXECUTE FUNCTION public.guard_group_info_updates();