import {mapHands} from './motion.mjs'

export class Camera {
  constructor(onFrame,onError) {
    this.onFrame = onFrame
    this.onError = onError
    this.video = document.createElement('video')
    this.video.muted = true
    this.video.playsInline = true
    this.token = 0
  }

  stop() {
    this.token++
    cancelAnimationFrame(this.frame)
    this.stream?.getTracks().forEach(t => t.stop())
    this.stream = this.video.srcObject = null
    this.model?.close()
    this.model = null
    this.previous = []
    this.onFrame([],performance.now())
  }

  async start() {
    this.stop()
    const token = this.token
    let stage = 'camera'
    const fail = err => {
      if (token !== this.token) return
      this.stop()
      const reasons = {
        NotAllowedError:'请在浏览器的网站设置中允许使用摄像头，再重试。',
        NotFoundError:'未找到摄像头，请连接设备后重试。',
        NotReadableError:'摄像头无法使用，请检查是否被其他应用占用。'
      }
      this.onError(stage==='model' ? '手部识别模型未能加载，请检查本地文件后重试。' :
        reasons[err.name] || '摄像头或识别已中断，请重试。')
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video:{facingMode:'user', width:{ideal:640},height:{ideal:480}},audio:false
      })
      if (token !== this.token) return stream.getTracks().forEach(t=>t.stop())
      this.stream = this.video.srcObject = stream
      stream.getVideoTracks()[0].onended = () => fail(new Error())
      await this.video.play()
      if (token !== this.token) return
      stage='model'
      const {FilesetResolver,HandLandmarker} = await import('./assets/package/vision_bundle.mjs')
      const files = await FilesetResolver.forVisionTasks(new URL('./assets/package/wasm',import.meta.url).href)
      if (token !== this.token) return
      const model = await HandLandmarker.createFromOptions(files,{
        baseOptions:{modelAssetPath:new URL('./assets/complete.task',import.meta.url).href},
        runningMode:'VIDEO',numHands:2,
        // The fingers overlap at the apex. Require two coherent hand tracks
        // in Motion instead of dropping both as soon as one score dips.
        minHandDetectionConfidence:.32,minHandPresenceConfidence:.32,minTrackingConfidence:.4
      })
      if (token !== this.token) return model.close()
      this.model = model
      stage='tracking'
      let last = -1, lastTime = -Infinity
      const loop = () => {
        if (token !== this.token) return
        try {
          const now = performance.now()
          const v = this.video
          if (v.readyState>=2 && v.currentTime!==last && now-lastTime>=32) {
            last = v.currentTime
            const result = model.detectForVideo(v,now)
            this.previous = mapHands(result,innerWidth,innerHeight,v.videoWidth,v.videoHeight,
              now-lastTime>250 ? [] : this.previous)
            lastTime=now
            this.onFrame(this.previous,now)
          } else if (now-lastTime>250 && this.previous.length) {
            this.previous=[]
            this.onFrame([],now)
          }
          this.frame=requestAnimationFrame(loop)
        } catch (err) { fail(err) }
      }
      loop()
    } catch (err) { fail(err) }
  }
}
