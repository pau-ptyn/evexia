# Test clip

`squat.mjpeg` is one real squat, used as Chrome's fake camera in `pose.spec.ts`. It is not part of the app and not in the repo, because it shows a real person. Without it, those tests are skipped. To make it, download the GIF below and change it with ffmpeg. A command like this should do it (not tested in this form):

```
ffmpeg -i "Bodyweight Squats.gif" -vf "select='not(mod(n,2))',scale=480:480,pad=640:480:80:0:gray" -c:v mjpeg -q:v 5 squat.mjpeg
```

- Source: [Bodyweight Squats.gif](https://commons.wikimedia.org/wiki/File:Bodyweight_Squats.gif) by Danielflefil, Wikimedia Commons
- Licence: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0), the same for this copy
- Changed: every second frame, made smaller (480 x 480), grey bars added to 640 x 480, saved as JPEG pictures in a row
