import { prisma } from "../../config/prisma.js";
import { AppError } from "../../utils/appError.js";
import { hashPassword } from "../../utils/password.js";
import { isUuid } from "../../utils/validators.js";
import { logger } from "../../utils/logger.js";
import { ROLES } from "../../utils/roles.js";

const STAFF_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
};

/**
 * Receptionist account management (ADMIN only).
 *
 * Only RECEPTIONIST accounts are managed here. Admin accounts are never created, edited or deactivated through the
 * API, and there is no public sign-up for staff: a receptionist exists only because an admin created the account.
 */
export class StaffService {
  async listStaff({ includeInactive = true } = {}) {
    const staff = await prisma.user.findMany({
      where: { role: ROLES.RECEPTIONIST, ...(includeInactive ? {} : { isActive: true }) },
      select: {
        ...STAFF_SELECT,
        sessions: { select: { createdAt: true }, orderBy: { createdAt: "desc" }, take: 1 },
      },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    });

    return staff.map(({ sessions, ...member }) => ({
      ...member,
      lastLoginAt: sessions[0]?.createdAt || null,
    }));
  }

  async createReceptionist(adminUser, { name, email, phone, password }) {
    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
      // Never silently promote an existing (customer) account to staff
      throw new AppError("An account with this email already exists. Use a different email for the staff account.", 409);
    }

    const member = await prisma.user.create({
      data: {
        name: name.trim(),
        email,
        phone: phone ? phone.trim() : null,
        passwordHash: await hashPassword(password),
        role: ROLES.RECEPTIONIST,
        authProvider: "LOCAL",
        // The admin vouches for the address; the receptionist can sign in straight away
        emailVerified: true,
        isActive: true,
      },
      select: STAFF_SELECT,
    });

    logger.info({ event: "staff.created", staffId: member.id, adminId: adminUser.id }, "Receptionist account created");
    return member;
  }

  async #findReceptionist(id) {
    if (!isUuid(id)) {
      throw new AppError("Staff member not found", 404);
    }
    const member = await prisma.user.findUnique({ where: { id }, select: STAFF_SELECT });
    if (!member || member.role !== ROLES.RECEPTIONIST) {
      throw new AppError("Staff member not found", 404);
    }
    return member;
  }

  async updateReceptionist(adminUser, id, { name, phone, isActive }) {
    const member = await this.#findReceptionist(id);

    const data = {};
    if (name !== undefined) data.name = name.trim();
    if (phone !== undefined) data.phone = phone ? phone.trim() : null;
    if (isActive !== undefined) data.isActive = isActive;

    const ops = [prisma.user.update({ where: { id }, data, select: STAFF_SELECT })];
    // Deactivation signs the receptionist out everywhere (refresh tokens revoked; access is also re-checked per request)
    if (isActive === false && member.isActive) {
      ops.push(prisma.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } }));
    }
    const [updated] = await prisma.$transaction(ops);

    logger.info(
      { event: "staff.updated", staffId: id, adminId: adminUser.id, isActive: updated.isActive },
      "Receptionist account updated"
    );
    return updated;
  }

  /**
   * Permanently removes a receptionist account.
   * Only allowed while the account has no history: bookings it created, payments it collected, check-ins/outs or
   * no-shows it recorded are an audit trail, so such an account must be deactivated instead (keeps the names).
   */
  async deleteReceptionist(adminUser, id) {
    const member = await this.#findReceptionist(id);

    const [bookingsCreated, paymentsCollected, stayActions] = await Promise.all([
      prisma.booking.count({ where: { createdById: id } }),
      prisma.payment.count({ where: { collectedById: id } }),
      prisma.booking.count({ where: { OR: [{ checkedInById: id }, { checkedOutById: id }, { noShowById: id }] } }),
    ]);
    if (bookingsCreated + paymentsCollected + stayActions > 0) {
      throw new AppError(
        `${member.name} has handled bookings or payments, so the account is kept for the audit trail. Deactivate it instead to remove their access.`,
        409
      );
    }

    // Sessions and OTP records are removed with the user (onDelete: Cascade)
    await prisma.user.delete({ where: { id } });

    logger.info({ event: "staff.deleted", staffId: id, adminId: adminUser.id }, "Receptionist account deleted");
    return { message: `${member.name}'s account has been removed.` };
  }

  async resetReceptionistPassword(adminUser, id, { newPassword }) {
    await this.#findReceptionist(id);

    await prisma.$transaction([
      prisma.user.update({ where: { id }, data: { passwordHash: await hashPassword(newPassword) } }),
      prisma.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);

    logger.info({ event: "staff.password_reset", staffId: id, adminId: adminUser.id }, "Receptionist password reset by admin");
    return { message: "Password updated. The staff member has been signed out of all devices." };
  }
}

export const staffService = new StaffService();
