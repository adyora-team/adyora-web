import { ImageResponse } from 'next/og';

export const size = {
  width: 180,
  height: 180,
};
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#080808',
          borderRadius: '36px',
        }}
      >
        <span
          style={{
            color: '#0066FF',
            fontSize: '92px',
            fontWeight: 900,
            fontStyle: 'italic',
            letterSpacing: '-0.05em',
            lineHeight: 1,
          }}
        >
          A
        </span>
        <span
          style={{
            color: '#FFFFFF',
            fontSize: '18px',
            fontWeight: 800,
            letterSpacing: '0.28em',
            marginTop: '6px',
          }}
        >
          ADYORA
        </span>
      </div>
    ),
    { ...size }
  );
}
