import { useState } from 'react';

const VIDEO_URL =
    'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260514_135830_bb6491d1-9b66-4aec-9722-13b4dfe3fb46.mp4';

export function VideoBackground() {
    // People who ask their device for less motion see a still frame.
    const [reduceMotion] = useState(
        () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    );

    return (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#22242e]">
            <video
                className="h-full w-full object-cover lg:translate-x-[27%] lg:[-webkit-mask-image:linear-gradient(to_right,transparent,black_28%)] lg:[mask-image:linear-gradient(to_right,transparent,black_28%)]"
                src={VIDEO_URL}
                autoPlay={!reduceMotion}
                muted
                loop
                playsInline
                preload="auto"
            />
            {/* Navy tint keeps white text readable over bright frames */}
            <div className="absolute inset-0 bg-gradient-to-r from-slate-950/70 via-slate-950/45 to-slate-950/30" />
        </div>
    );
}