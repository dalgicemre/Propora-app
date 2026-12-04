-- Nine-stage investment pipeline (product requirements §16).
-- Existing rows are mapped to the closest new stage; no row is removed.

alter table public.analyses drop constraint if exists analyses_status_check;

update public.analyses set status = case status
  when 'researching' then 'discovered'
  when 'shortlisted' then 'under_review'
  when 'offer_made' then 'offer_submitted'
  else status
end;

alter table public.analyses alter column status set default 'discovered';

alter table public.analyses add constraint analyses_status_check check (status in (
  'discovered', 'under_review', 'contacted_agent', 'viewing_scheduled', 'negotiating',
  'offer_submitted', 'due_diligence', 'purchased', 'rejected'
));
