/*
# Allow staff and mechanics to create their own daily tasks

1. Purpose
   Mechanics and staff could previously only receive tasks; only masters and
   managers could create them. Staff and mechanics now need to record what they
   did during a day by creating their own tasks.

2. Security changes
   - Table: `daily_tasks`
   - Adds an INSERT row level security policy "Staff can create their own
     assigned daily tasks" for the `authenticated` role. It allows a row only
     when:
       * the task is assigned to the person creating it (`assigned_to` =
         `auth.uid()`), so nobody can create a task for someone else,
       * the task belongs to the creator's own company, and
       * the creator's role in `user_profiles` is `staff` or `mechanic`
         (owners and managers are not affected; managers already have their own
         policy).
   - Existing policies (manager/master create, view, update, delete) are
     unchanged.

3. Notes
   - The policy is drop-then-create so the migration is idempotent.
   - No data is modified; this only widens who may insert self-assigned rows.
*/

DROP POLICY IF EXISTS "Staff can create their own assigned daily tasks" ON daily_tasks;

CREATE POLICY "Staff can create their own assigned daily tasks"
ON daily_tasks FOR INSERT
TO authenticated
WITH CHECK (
  assigned_to = auth.uid()
  AND company_id = (SELECT company_id FROM user_profiles WHERE user_id = auth.uid() LIMIT 1)
  AND (SELECT role FROM user_profiles WHERE user_id = auth.uid() LIMIT 1) IN ('staff', 'mechanic')
);
