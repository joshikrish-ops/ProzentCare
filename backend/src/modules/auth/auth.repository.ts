import { AppDataSource } from "../../database/data-source";
import { User } from "../../entities/master/User";

export const authRepository = {
  findByEmail(email: string) {
    return AppDataSource.getRepository(User).findOne({ where: { email } });
  },
  findById(id: string) {
    return AppDataSource.getRepository(User).findOne({ where: { id } });
  },
  findByResetTokenHash(resetTokenHash: string) {
    return AppDataSource.getRepository(User).findOne({ where: { resetTokenHash } });
  },
  save(user: User) {
    return AppDataSource.getRepository(User).save(user);
  },
};
