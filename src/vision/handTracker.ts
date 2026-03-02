import { HandLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";

export interface HandState {
    isDetected: boolean;
    isPinching: boolean;
    cursor: { x: number; y: number } | null;
    landmarks: any[] | null;
    distance: number;
}

export class HandTracker {
    private handLandmarker: HandLandmarker | null = null;
    private video: HTMLVideoElement | null = null;
    private lastVideoTime = -1;

    // Pinch settings
    private readonly PINCH_THRESHOLD_ON = 0.04;
    private readonly PINCH_THRESHOLD_OFF = 0.06;
    private isPinching = false;

    private initPromise: Promise<void> | null = null;

    async initialize() {
        if (this.initPromise) return this.initPromise;

        this.initPromise = (async () => {
            const vision = await FilesetResolver.forVisionTasks(
                "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.0/wasm"
            );
            this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
                baseOptions: {
                    modelAssetPath: `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`,
                    delegate: "GPU"
                },
                runningMode: "VIDEO",
                numHands: 2
            });
        })();

        return this.initPromise;
    }

    setVideo(video: HTMLVideoElement) {
        this.video = video;
    }

    update(): HandState {
        const defaultState: HandState = {
            isDetected: false,
            isPinching: false,
            cursor: null,
            landmarks: null,
            distance: 0
        };

        if (!this.handLandmarker || !this.video || this.video.readyState < 2) {
            return defaultState;
        }

        const startTimeMs = performance.now();
        if (this.lastVideoTime !== this.video.currentTime) {
            this.lastVideoTime = this.video.currentTime;
            const results = this.handLandmarker.detectForVideo(this.video, startTimeMs);

            if (results.landmarks && results.landmarks.length > 0) {
                const landmarks = results.landmarks[0]; // Tracking first hand

                // Thumb tip (4) and Index tip (8)
                const thumbTip = landmarks[4];
                const indexTip = landmarks[8];

                const dx = thumbTip.x - indexTip.x;
                const dy = thumbTip.y - indexTip.y;
                const dz = thumbTip.z - indexTip.z;
                const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);

                // Hysteresis for pinch detection
                if (!this.isPinching && distance < this.PINCH_THRESHOLD_ON) {
                    this.isPinching = true;
                } else if (this.isPinching && distance > this.PINCH_THRESHOLD_OFF) {
                    this.isPinching = false;
                }

                const cursor = {
                    x: indexTip.x,
                    y: indexTip.y
                };

                return {
                    isDetected: true,
                    isPinching: this.isPinching, // keeping this for visual effect if needed
                    cursor,
                    landmarks,
                    distance
                };
            }
        }

        return defaultState;
    }
}
