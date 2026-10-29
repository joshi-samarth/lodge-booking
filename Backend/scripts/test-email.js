import "dotenv/config";
import { emailService } from "../src/services/email.service.js";
import { config } from "../src/config/index.js";

async function main() {
  const recipient = process.argv[2] || config.email.brevo?.senderEmail || "cartique68@gmail.com";

  console.log("=========================================");
  console.log("   Lodge Booking - Email Service Test    ");
  console.log("=========================================");
  console.log(`Provider:  ${config.email.provider}`);
  console.log(`From:      ${config.email.from}`);
  console.log(`Recipient: ${recipient}`);
  console.log("-----------------------------------------");

  console.log("\n1. Verifying Email Provider Connection...");
  const verifyResult = await emailService.verifyConnection();

  if (!verifyResult.success) {
    console.error("❌ Connection verification failed:", verifyResult.error);
    process.exit(1);
  }

  console.log("✅ Provider connection verified successfully!");

  console.log(`\n2. Sending test OTP verification email to: ${recipient}...`);
  try {
    const testOtp = Math.floor(100000 + Math.random() * 900000).toString();
    const sendResult = await emailService.sendVerificationOtp({
      email: recipient,
      name: "Valued Guest",
      otp: testOtp,
    });

    console.log("✅ Email sent successfully!");
    console.log(`   Message ID: ${sendResult.messageId}`);
    console.log(`   Provider:   ${sendResult.provider}`);
    console.log(`   Test OTP:   ${testOtp}`);
    console.log("\n👉 Please check your inbox (and spam/junk folder) for the verification email!");
  } catch (error) {
    console.error("❌ Failed to send email:", error.message);
    process.exit(1);
  }
}

main();

