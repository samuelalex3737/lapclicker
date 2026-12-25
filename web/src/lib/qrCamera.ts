/**
 * Reads QR codes from the phone's camera (Android app). Each picture is looked at in memory on the
 * phone and dropped: nothing is saved or sent. The reader (jsQR) loads the first time it is needed.
 */

export type CameraProblem = 'denied' | 'missing'

/** Enough detail for a QR code on a laptop screen, small enough to read several times a second. */
const SIZE = 640
const PAUSE_MS = 120

const loadReader = () => import('jsqr').then((m) => m.default)

/** Shows the camera in `video` and reports every QR code seen, until the returned function is called. */
export function watchForQr(video: HTMLVideoElement, on: { text: (text: string) => void; problem: (problem: CameraProblem) => void }): () => void {
  let stopped = false
  let stream: MediaStream | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  // A failed step may finish after stop(): read through a function, so it is checked afresh.
  const isStopped = () => stopped

  const release = () => {
    for (const track of stream?.getTracks() ?? []) track.stop()
    stream = null
    video.srcObject = null
  }

  const run = async () => {
    // Missing on a page that isn't secure, and on a phone without a camera.
    const devices = navigator.mediaDevices as MediaDevices | undefined
    if (devices === undefined) throw new Error('no camera')
    stream = await devices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
    })
    if (isStopped()) {
      release()
      return
    }
    video.srcObject = stream
    const [read] = await Promise.all([loadReader(), video.play()])
    const canvas = document.createElement('canvas')
    const paint = canvas.getContext('2d', { willReadFrequently: true })
    if (paint === null) throw new Error('no canvas')

    const look = () => {
      if (isStopped()) return
      // The square in the middle of the picture, where the frame on screen is.
      const side = Math.min(video.videoWidth, video.videoHeight)
      if (side > 0) {
        const size = Math.min(SIZE, side)
        if (canvas.width !== size) canvas.width = canvas.height = size
        paint.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, size, size)
        const found = read(paint.getImageData(0, 0, size, size).data, size, size)
        if (found !== null && found.data !== '') on.text(found.data)
      }
      timer = setTimeout(look, PAUSE_MS)
    }
    look()
  }

  run().catch((e: unknown) => {
    release()
    if (isStopped()) return
    on.problem(e instanceof DOMException && e.name === 'NotAllowedError' ? 'denied' : 'missing')
  })

  return () => {
    stopped = true
    clearTimeout(timer)
    release()
  }
}
