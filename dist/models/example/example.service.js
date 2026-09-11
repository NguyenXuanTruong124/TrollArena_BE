"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ExampleService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../prisma/prisma.service");
let ExampleService = class ExampleService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async create(createExampleDto) {
        return this.prisma.example.create({
            data: createExampleDto,
        });
    }
    async findAll() {
        return this.prisma.example.findMany();
    }
    async findOne(id) {
        return this.prisma.example.findUnique({
            where: { id },
        });
    }
    async update(id, updateExampleDto) {
        return this.prisma.example.update({
            where: { id },
            data: updateExampleDto,
        });
    }
    async remove(id) {
        return this.prisma.example.delete({
            where: { id },
        });
    }
};
exports.ExampleService = ExampleService;
exports.ExampleService = ExampleService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], ExampleService);
//# sourceMappingURL=example.service.js.map