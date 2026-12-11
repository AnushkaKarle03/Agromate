import { Resend } from "resend";
import twilio from "twilio";

function isConfigured(val) {
  return Boolean(val && !/^(your_|replace_|ACx)/i.test(val));
}

export async function sendOtp({ channel, target, otp }) {
  const isTest = process.env.NODE_ENV === "test";

  if (
    !isTest &&
    channel === "email" &&
    isConfigured(process.env.EMAIL_USER) &&
    isConfigured(process.env.EMAIL_APP_PASSWORD)
  ) {
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_APP_PASSWORD.replace(/\s+/g, ""),
      },
    });
    await transporter.sendMail({
      from: `"AgroMate" <${process.env.EMAIL_USER}>`,
      to: target,
      subject: "Your AgroMate Verification OTP",
      text: `Your AgroMate OTP is ${otp}. It expires in 5 minutes.`,
      html: `<p>Your AgroMate OTP is <strong>${otp}</strong>. It expires in 5 minutes.</p>`,
    });
    return { delivered: true, provider: "gmail" };
  }
  if (
    !isTest &&
    channel === "email" &&
    isConfigured(process.env.RESEND_API_KEY)
  ) {
    const resend = new Resend(process.env.RESEND_API_KEY);

    const { data, error } = await resend.emails.send({
      from: process.env.EMAIL_FROM || "AgroMate <onboarding@resend.dev>",
      to: target,
      subject: "Your AgroMate Verification OTP",
      text: `Your AgroMate OTP is ${otp}. It expires in 5 minutes.`,
      html: `<p>Your AgroMate OTP is <strong>${otp}</strong>. It expires in 5 minutes.</p>`,
    });

    if (error) {
      throw new Error(`Resend email failed: ${error.message}`);
    }

    return { delivered: true, provider: "resend" };
  }


  if (
    !isTest &&
    channel === "sms" &&
    isConfigured(process.env.TWILIO_ACCOUNT_SID) &&
    isConfigured(process.env.TWILIO_AUTH_TOKEN) &&
    isConfigured(process.env.TWILIO_PHONE_NUMBER)
  ) {
    const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    const countryCode = process.env.DEFAULT_COUNTRY_CODE || "+91";
    const toNumber = target.startsWith("+") ? target : `${countryCode}${target}`;
    await client.messages.create({
      body: `Your AgroMate OTP is ${otp}. It expires in 5 minutes.`,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: toNumber,
    });
    return { delivered: true, provider: "twilio" };
  }

  if (isTest) return { delivered: false, provider: "test" };
  if (process.env.NODE_ENV === "production") {
    return { delivered: false, provider: "unconfigured" };
  }

  console.info(`Development OTP for ${channel.toUpperCase()}: ${otp}`);
  return { delivered: false, provider: "dev-console" };
}
