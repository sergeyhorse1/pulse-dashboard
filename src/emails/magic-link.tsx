interface MagicLinkEmailProps {
  url: string;
}

// Inline-стили — почтовые клиенты не тянут внешний CSS. Рендерится через @react-email/render (resend SDK).
export function MagicLinkEmail({ url }: MagicLinkEmailProps) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          padding: "40px 0",
          backgroundColor: "#f4f4f5",
          fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif",
        }}
      >
        <table role="presentation" width="100%" cellPadding={0} cellSpacing={0}>
          <tbody>
            <tr>
              <td align="center">
                <table
                  role="presentation"
                  width={440}
                  cellPadding={0}
                  cellSpacing={0}
                  style={{
                    backgroundColor: "#ffffff",
                    borderRadius: 12,
                    padding: 32,
                  }}
                >
                  <tbody>
                    <tr>
                      <td>
                        <h1
                          style={{
                            margin: "0 0 8px",
                            fontSize: 20,
                            color: "#18181b",
                          }}
                        >
                          Sign in to Pulse
                        </h1>
                        <p
                          style={{
                            margin: "0 0 24px",
                            fontSize: 14,
                            lineHeight: "22px",
                            color: "#52525b",
                          }}
                        >
                          Click the button below to sign in. This link expires
                          in 24 hours and can be used only once.
                        </p>
                        <a
                          href={url}
                          style={{
                            display: "inline-block",
                            padding: "12px 24px",
                            backgroundColor: "#18181b",
                            color: "#ffffff",
                            borderRadius: 8,
                            fontSize: 14,
                            fontWeight: 600,
                            textDecoration: "none",
                          }}
                        >
                          Sign in
                        </a>
                        <p
                          style={{
                            margin: "24px 0 0",
                            fontSize: 12,
                            color: "#a1a1aa",
                          }}
                        >
                          If you didn&apos;t request this, you can safely ignore
                          this email.
                        </p>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>
      </body>
    </html>
  );
}
