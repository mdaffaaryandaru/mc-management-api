import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, QueryFilter, Types } from 'mongoose';
import { QueryRegionDto } from './dtos/query-region.dto';
import { Region, RegionDocument } from './entities/region.entity';

const NOT_FOUND = 'Wilayah tidak ditemukan.';

/** Hanya ambil field yang dipakai API; kolom statistik `t_*` dan `map` tidak perlu. */
const REGION_FIELDS = [
  'name',
  'type',
  'code',
  'level',
  'parent',
  'parent_name',
  'parent_type',
  'p_country',
  'p_country_name',
  'p_province',
  'p_province_name',
  'p_city',
  'p_city_name',
  'p_district',
  'p_district_name',
  'p_sub_district',
  'p_sub_district_name',
  'created_at',
  'updated_at',
].join(' ');

const escapeRegex = (value: string) =>
  value.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

@Injectable()
export class RegionsService {
  constructor(
    @InjectModel(Region.name)
    private readonly regionModel: Model<RegionDocument>,
  ) {}

  /** Daftar wilayah, bisa difilter per level dan induk untuk dropdown bertingkat. */
  async list(query: QueryRegionDto = { page: 1, limit: 50 }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(500, Math.max(1, Number(query.limit) || 50));

    const filter: QueryFilter<RegionDocument> = {};
    if (query.level) filter.level = query.level;
    if (query.parent) filter.parent = new Types.ObjectId(this.objectId(query.parent));
    if (query.q?.trim()) {
      filter.name = new RegExp(escapeRegex(query.q), 'i');
    }

    const [items, total] = await Promise.all([
      this.regionModel
        .find(filter)
        .select(REGION_FIELDS)
        .sort({ name: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.regionModel.countDocuments(filter),
    ]);

    return {
      items: items.map((item) => this.serialize(item)),
      meta: { total, page, limit, pageCount: Math.ceil(total / limit) || 1 },
    };
  }

  async findOne(id: string) {
    const region = await this.regionModel
      .findById(this.objectId(id))
      .select(REGION_FIELDS)
      .lean();
    if (!region) throw new NotFoundException(NOT_FOUND);
    return this.serialize(region);
  }

  private serialize(doc: { _id: Types.ObjectId } & Partial<Region>) {
    const {
      _id,
      parent,
      parent_name,
      parent_type,
      p_country,
      p_country_name,
      p_province,
      p_province_name,
      p_city,
      p_city_name,
      p_district,
      p_district_name,
      p_sub_district,
      p_sub_district_name,
      created_at,
      updated_at,
      ...rest
    } = doc;

    return {
      id: _id.toString(),
      ...rest,
      parentId: parent ? parent.toString() : null,
      parentName: parent_name ?? null,
      parentType: parent_type ?? null,
      countryId: p_country ? p_country.toString() : null,
      countryName: p_country_name ?? null,
      provinceId: p_province ? p_province.toString() : null,
      provinceName: p_province_name ?? null,
      cityId: p_city ? p_city.toString() : null,
      cityName: p_city_name ?? null,
      districtId: p_district ? p_district.toString() : null,
      districtName: p_district_name ?? null,
      subDistrictId: p_sub_district ? p_sub_district.toString() : null,
      subDistrictName: p_sub_district_name ?? null,
      createdAt: created_at ?? null,
      updatedAt: updated_at ?? null,
    };
  }

  private objectId(id: string) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException(NOT_FOUND);
    return id;
  }
}
