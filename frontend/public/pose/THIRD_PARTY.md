# Body tracking: third party notice

Both parts run on the device. Both are from Google and use the Apache License 2.0.
The build puts the full licence and notice next to this file as `LICENSE.txt` and `NOTICE.txt`.

## Model

- File: `pose_landmarker_lite.v1.task`, not changed, 5,777,746 bytes
- Name: MediaPipe Pose Landmarker Lite (BlazePose GHUM 3D), float16, version 1
- From: https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task
- SHA-256: `59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a`
- Licence is named in the model card: https://storage.googleapis.com/mediapipe-assets/Model%20Card%20BlazePose%20GHUM%203D.pdf

## Code

- `@mediapipe/tasks-vision` 1.5.0 from npm, not changed
- MediaPipe sends usage numbers to `odml.pa.googleapis.com`. Evexia blocks this in `src/pose/camera.worker.ts`.
