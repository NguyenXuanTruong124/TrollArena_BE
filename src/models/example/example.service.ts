import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateExampleDto } from './dto/create-example.dto';
import { UpdateExampleDto } from './dto/update-example.dto';

@Injectable()
export class ExampleService {
  constructor(private readonly prisma: PrismaService) {}

  async create(createExampleDto: CreateExampleDto) {
    return this.prisma.example.create({
      data: createExampleDto,
    });
  }

  async findAll() {
    return this.prisma.example.findMany();
  }

  async findOne(id: string) {
    return this.prisma.example.findUnique({
      where: { id },
    });
  }

  async update(id: string, updateExampleDto: UpdateExampleDto) {
    return this.prisma.example.update({
      where: { id },
      data: updateExampleDto,
    });
  }

  async remove(id: string) {
    return this.prisma.example.delete({
      where: { id },
    });
  }
}
