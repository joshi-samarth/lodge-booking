import { AppError } from "../../utils/appError.js";

export class AuthService {
  async register(_input) {
    // TODO: A2 - Implement user registration, password hashing, and user persistence
    throw new AppError("Method not implemented - A2 registration pending", 501);
  }

  async verifyEmail(_input) {
    // TODO: A4 - Implement email OTP verification logic
    throw new AppError("Method not implemented - A4 email verification pending", 501);
  }

  async resendOtp(_input) {
    // TODO: A4 - Implement resending OTP logic
    throw new AppError("Method not implemented - A4 resend OTP pending", 501);
  }

  async login(_input) {
    // TODO: A5 - Implement user login authentication & token generation
    throw new AppError("Method not implemented - A5 login pending", 501);
  }

  async forgotPassword(_input) {
    // TODO: A10 - Implement forgot password OTP generation
    throw new AppError("Method not implemented - A10 forgot password pending", 501);
  }

  async resetPassword(_input) {
    // TODO: A10 - Implement password reset verification & update
    throw new AppError("Method not implemented - A10 reset password pending", 501);
  }
}

export const authService = new AuthService();