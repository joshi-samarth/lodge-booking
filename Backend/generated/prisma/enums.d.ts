export declare const UserRole: {
    readonly CUSTOMER: 'CUSTOMER';
    readonly ADMIN: 'ADMIN';
};
export type UserRole = (typeof UserRole)[keyof typeof UserRole];
export declare const AuthProvider: {
    readonly LOCAL: 'LOCAL';
    readonly GOOGLE: 'GOOGLE';
};
export type AuthProvider = (typeof AuthProvider)[keyof typeof AuthProvider];
export declare const OtpPurpose: {
    readonly EMAIL_VERIFICATION: 'EMAIL_VERIFICATION';
    readonly PASSWORD_RESET: 'PASSWORD_RESET';
};
export type OtpPurpose = (typeof OtpPurpose)[keyof typeof OtpPurpose];
export declare const RoomStatus: {
    readonly ACTIVE: 'ACTIVE';
    readonly MAINTENANCE: 'MAINTENANCE';
    readonly INACTIVE: 'INACTIVE';
};
export type RoomStatus = (typeof RoomStatus)[keyof typeof RoomStatus];
export declare const BookingStatus: {
    readonly PENDING: 'PENDING';
    readonly CONFIRMED: 'CONFIRMED';
    readonly CANCELLED: 'CANCELLED';
    readonly COMPLETED: 'COMPLETED';
};
export type BookingStatus = (typeof BookingStatus)[keyof typeof BookingStatus];
export declare const PaymentMethod: {
    readonly RAZORPAY: 'RAZORPAY';
    readonly CASH: 'CASH';
    readonly UPI: 'UPI';
};
export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];
export declare const PaymentStatus: {
    readonly CREATED: 'CREATED';
    readonly PENDING: 'PENDING';
    readonly SUCCESS: 'SUCCESS';
    readonly FAILED: 'FAILED';
};
export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];
export declare const RefundStatus: {
    readonly PENDING: 'PENDING';
    readonly SUCCESS: 'SUCCESS';
    readonly FAILED: 'FAILED';
};
export type RefundStatus = (typeof RefundStatus)[keyof typeof RefundStatus];
//# sourceMappingURL=enums.d.ts.map