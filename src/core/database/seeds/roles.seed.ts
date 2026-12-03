import { Model } from 'mongoose';
import { RoleDocument } from '../../../modules/roles/entities/role.entity';

export const DEFAULT_ROLES = [
  {
    key: 'super_admin',
    name: 'Super Admin',
    description:
      'Akses penuh termasuk administrasi sistem, pengelolaan role, dan pembukaan NIK.',
    isSystem: true,
    permissions: [],
  },
];

export async function seedRoles(roleModel: Model<RoleDocument>) {
  await roleModel.bulkWrite(
    DEFAULT_ROLES.map((role) => ({
      updateOne: {
        filter: { key: role.key },
        update: {
          $set: {
            name: role.name,
            description: role.description,
            isSystem: true,
          },
          $setOnInsert: {
            key: role.key,
            permissions: role.permissions,
          },
        },
        upsert: true,
      },
    })),
  );
}
