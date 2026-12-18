CREATE UNIQUE INDEX IF NOT EXISTS employees_driver_id_unique
  ON public.employees (driver_id)
  WHERE driver_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.sync_employee_from_fleet_driver()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $function$
BEGIN
  IF TG_OP = 'DELETE' THEN
    UPDATE public.employees
    SET driver_id = NULL,
        status = 'nieaktywny'
    WHERE driver_id = OLD.id;
    RETURN OLD;
  END IF;

  INSERT INTO public.employees (
    full_name,
    phone,
    position,
    employee_type,
    driver_id,
    status,
    created_by
  )
  VALUES (
    concat_ws(' ', NULLIF(NEW.first_name, ''), NULLIF(NEW.last_name, '')),
    NEW.phone,
    'Kierowca',
    'kierowca',
    NEW.id,
    CASE WHEN NEW.status = 'nieaktywny' THEN 'nieaktywny' ELSE 'aktywny' END,
    auth.uid()
  )
  ON CONFLICT (driver_id) WHERE driver_id IS NOT NULL
  DO UPDATE SET
    full_name = EXCLUDED.full_name,
    phone = EXCLUDED.phone,
    position = 'Kierowca',
    employee_type = 'kierowca',
    status = EXCLUDED.status;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_sync_employee_from_fleet_driver ON public.fleet_drivers;
CREATE TRIGGER trg_sync_employee_from_fleet_driver
AFTER INSERT OR UPDATE OF first_name, last_name, phone, status ON public.fleet_drivers
FOR EACH ROW
EXECUTE FUNCTION public.sync_employee_from_fleet_driver();

DROP TRIGGER IF EXISTS trg_preserve_employee_on_fleet_driver_delete ON public.fleet_drivers;
CREATE TRIGGER trg_preserve_employee_on_fleet_driver_delete
BEFORE DELETE ON public.fleet_drivers
FOR EACH ROW
EXECUTE FUNCTION public.sync_employee_from_fleet_driver();

INSERT INTO public.employees (
  full_name,
  phone,
  position,
  employee_type,
  driver_id,
  status,
  created_by
)
SELECT
  concat_ws(' ', NULLIF(d.first_name, ''), NULLIF(d.last_name, '')),
  d.phone,
  'Kierowca',
  'kierowca',
  d.id,
  CASE WHEN d.status = 'nieaktywny' THEN 'nieaktywny' ELSE 'aktywny' END,
  NULL
FROM public.fleet_drivers AS d
ON CONFLICT (driver_id) WHERE driver_id IS NOT NULL
DO UPDATE SET
  full_name = EXCLUDED.full_name,
  phone = EXCLUDED.phone,
  position = 'Kierowca',
  employee_type = 'kierowca',
  status = EXCLUDED.status;