import * as runtime from "@prisma/client/runtime/client";
import * as $Class from "./internal/class.js";
import * as Prisma from "./internal/prismaNamespace.js";
export * as $Enums from './enums.js';
export * from "./enums.js";
/**
 * ## Prisma Client
 *
 * Type-safe database client for TypeScript
 * @example
 * ```
 * const prisma = new PrismaClient({
 *   adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL })
 * })
 * // Fetch zero or more Users
 * const users = await prisma.user.findMany()
 * ```
 *
 * Read more in our [docs](https://pris.ly/d/client).
 */
export declare const PrismaClient: $Class.PrismaClientConstructor;
export type PrismaClient<LogOpts extends Prisma.LogLevel = never, OmitOpts extends Prisma.PrismaClientOptions["omit"] = Prisma.PrismaClientOptions["omit"], ExtArgs extends runtime.Types.Extensions.InternalArgs = runtime.Types.Extensions.DefaultArgs> = $Class.PrismaClient<LogOpts, OmitOpts, ExtArgs>;
export { Prisma };
/**
 * Model User
 *
 */
export type User = Prisma.UserModel;
/**
 * Model OtpVerification
 *
 */
export type OtpVerification = Prisma.OtpVerificationModel;
/**
 * Model Session
 *
 */
export type Session = Prisma.SessionModel;
/**
 * Model Lodge
 *
 */
export type Lodge = Prisma.LodgeModel;
/**
 * Model RoomType
 *
 */
export type RoomType = Prisma.RoomTypeModel;
/**
 * Model Room
 *
 */
export type Room = Prisma.RoomModel;
/**
 * Model Amenity
 *
 */
export type Amenity = Prisma.AmenityModel;
/**
 * Model LodgeAmenity
 *
 */
export type LodgeAmenity = Prisma.LodgeAmenityModel;
/**
 * Model RoomAmenity
 *
 */
export type RoomAmenity = Prisma.RoomAmenityModel;
/**
 * Model Image
 *
 */
export type Image = Prisma.ImageModel;
/**
 * Model RoomBlock
 *
 */
export type RoomBlock = Prisma.RoomBlockModel;
/**
 * Model Booking
 *
 */
export type Booking = Prisma.BookingModel;
/**
 * Model BookingRoom
 *
 */
export type BookingRoom = Prisma.BookingRoomModel;
/**
 * Model Payment
 *
 */
export type Payment = Prisma.PaymentModel;
/**
 * Model CancellationRule
 *
 */
export type CancellationRule = Prisma.CancellationRuleModel;
/**
 * Model Refund
 *
 */
export type Refund = Prisma.RefundModel;
/**
 * Model Review
 *
 */
export type Review = Prisma.ReviewModel;
//# sourceMappingURL=client.d.ts.map