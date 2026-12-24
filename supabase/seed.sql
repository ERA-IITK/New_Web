-- Placeholder domains and tasks. Edit everything from the admin portal.
insert into public.domains (id, name, blurb, art, sort) values
  (1, 'Mechanical Design & Electronics', 'Chassis, omni-wheel drive, kicker and the boards that run them.', 'gear', 1),
  (2, 'Localisation', 'Working out where the robot is from noisy sensors.', 'field', 2),
  (3, 'Design & Path Planning', 'Getting to the ball without hitting anyone.', 'path', 3),
  (4, 'Tracking', 'Finding and following the ball with machine learning.', 'track', 4)
on conflict do nothing;
select setval(pg_get_serial_sequence('public.domains', 'id'), 4);

insert into public.tasks (domain_id, title, brief, kind, is_mandatory, is_published, max_points, kaggle_slug) values
  (1, 'Design a ball-handling mechanism', E'Placeholder brief.\n\nDesign a mechanism that keeps a size 5 football in contact with a moving robot.\n\n- Submit CAD or drawings as a PDF, or a link to the model\n- One page on motor choice and wiring', 'review', false, true, 100, null),
  (2, 'Localise a robot on the field', E'Placeholder brief.\n\nEstimate the robot pose from the wheel odometry and field-line detections provided.\n\n- Submit a GitHub link\n- Include a plot of estimated against true path', 'review', false, true, 100, null),
  (3, 'Plan a path through moving opponents', E'Placeholder brief.\n\nWrite a planner that takes the robot from its own half to the ball while opponents move.\n\n- Submit a GitHub link\n- Say what your planner does when no path exists', 'review', true, true, 100, null),
  (4, 'Detect the ball', E'Placeholder brief.\n\nTrain a model on the images provided and submit predictions on Kaggle. Your rank here is your rank there.', 'kaggle', true, false, 100, null)
on conflict do nothing;
