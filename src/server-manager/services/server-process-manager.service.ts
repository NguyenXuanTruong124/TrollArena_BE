import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChildProcess, spawn, exec } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';

@Injectable()
export class ServerProcessManagerService implements OnApplicationShutdown {
  private readonly logger = new Logger('ServerProcessManagerService');
  private readonly processes = new Map<string, ChildProcess>();

  constructor(private readonly configService: ConfigService) {}

  /**
   * Khởi chạy một tiến trình Unity Dedicated Server cho Room tương ứng
   */
  async startServer(roomId: string, port: number): Promise<boolean> {
    const normalizedRoomId = roomId.trim().toUpperCase();

    if (this.processes.has(normalizedRoomId)) {
      this.logger.warn(`[SERVER-PROCESS] Tiến trình server cho Room [${normalizedRoomId}] đã tồn tại.`);
      return false;
    }

    const isWindows = process.platform === 'win32';
    const configuredPath = isWindows
      ? this.configService.get<string>(
          'GAME_SERVER_WINDOWS_EXECUTABLE',
          '../BuildServer/TrollArena_GameServer.exe',
        )
      : this.configService.get<string>(
          'GAME_SERVER_LINUX_EXECUTABLE',
          '../BuildServer/Linux/TrollArena_GameServer.x86_64',
        );

    if (!configuredPath) {
      this.logger.error('[SERVER-PROCESS] ❌ Đường dẫn file thực thi Unity GameServer chưa được cấu hình.');
      return false;
    }

    // Tìm file thực thi theo đường dẫn cấu hình hoặc các vị trí fallback
    let executablePath = path.resolve(process.cwd(), configuredPath);

    if (!fs.existsSync(executablePath)) {
      // Fallback 1: Tìm tại ../BuildServer
      const fallback1 = path.resolve(
        process.cwd(),
        isWindows ? '../BuildServer/TrollArena_GameServer.exe' : '../BuildServer/TrollArena_GameServer.x86_64',
      );
      // Fallback 2: Tìm tại ../Builds/Server/...
      const fallback2 = path.resolve(
        process.cwd(),
        isWindows
          ? '../Builds/Server/Windows/TrollArena_GameServer.exe'
          : '../Builds/Server/Linux/TrollArena_GameServer.x86_64',
      );

      if (fs.existsSync(fallback1)) {
        executablePath = fallback1;
      } else if (fs.existsSync(fallback2)) {
        executablePath = fallback2;
      } else {
        this.logger.error(`[SERVER-PROCESS] ❌ Không tìm thấy file thực thi Game Server tại: ${executablePath}`);
        return false;
      }
    }

    const workingDir = path.dirname(executablePath);
    const cleanupToken = this.configService.get<string>(
      'GAME_SERVER_CLEANUP_TOKEN',
      'trollarena_secure_cleanup_token_2026',
    );
    const serverPort = this.configService.get<number>('PORT', 3000);
    const managerUrl = this.configService.get<string>(
      'GAME_SERVER_MANAGER_URL',
      `http://127.0.0.1:${serverPort}`,
    );

    // Thư mục lưu file log riêng cho từng room
    const logDir = path.resolve(process.cwd(), 'ServerLogs');
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }
    const logPath = path.join(logDir, `server_${normalizedRoomId}.log`);

    const args = [
      '-batchmode',
      '-nographics',
      '-port',
      port.toString(),
      '-roomId',
      normalizedRoomId,
      '-logFile',
      logPath,
    ];

    try {
      this.logger.log(
        `[SERVER-PROCESS] 🚀 Đang khởi động Unity Dedicated Server cho Room [${normalizedRoomId}] trên port ${port}...`,
      );

      const child = spawn(executablePath, args, {
        cwd: workingDir,
        env: {
          ...process.env,
          TROLLARENA_CLEANUP_TOKEN: cleanupToken,
          TROLLARENA_MANAGER_URL: managerUrl,
        },
        detached: true,
        stdio: 'ignore',
      });

      if (!child || !child.pid) {
        this.logger.error(`[SERVER-PROCESS] ❌ Không thể spawn tiến trình server cho Room [${normalizedRoomId}]`);
        return false;
      }

      // Unref để tiến trình server con có thể chạy độc lập
      child.unref();

      // Đợi 1 giây để kiểm tra tiến trình có bị crash / thoát sớm ngay lập tức không
      const exitedEarly = await new Promise<boolean>((resolve) => {
        let isDone = false;

        const onExit = () => {
          if (!isDone) {
            isDone = true;
            resolve(true);
          }
        };

        child.once('exit', onExit);
        child.once('error', onExit);

        setTimeout(() => {
          if (!isDone) {
            isDone = true;
            child.removeListener('exit', onExit);
            child.removeListener('error', onExit);
            resolve(false);
          }
        }, 1000);
      });

      if (exitedEarly) {
        this.logger.error(
          `[SERVER-PROCESS] ❌ Unity Server thoát ngay lập tức sau khi bật (Room [${normalizedRoomId}], ExitCode=${child.exitCode}). Vui lòng xem log: ${logPath}`,
        );
        return false;
      }

      this.processes.set(normalizedRoomId, child);

      child.on('exit', (code) => {
        this.logger.log(`[SERVER-PROCESS] ℹ️ Tiến trình Room [${normalizedRoomId}] (PID: ${child.pid}) đã kết thúc (Code: ${code})`);
        this.processes.delete(normalizedRoomId);
      });

      this.logger.log(
        `[SERVER-PROCESS] ✅ Unity Server đã khởi chạy thành công: Room [${normalizedRoomId}], Port ${port}, PID ${child.pid}`,
      );

      return true;
    } catch (error: any) {
      this.logger.error(
        `[SERVER-PROCESS] ❌ Lỗi khi khởi động Unity Server Room [${normalizedRoomId}]: ${error.message}`,
        error.stack,
      );
      return false;
    }
  }

  /**
   * Kiểm tra tiến trình của Room có đang chạy không
   */
  isServerRunning(roomId: string): boolean {
    const normalizedRoomId = roomId.trim().toUpperCase();
    const child = this.processes.get(normalizedRoomId);
    if (!child || child.killed || child.exitCode !== null) {
      return false;
    }

    try {
      // Gửi tín hiệu 0 để kiểm tra PID có thực sự tồn tại trong OS không
      process.kill(child.pid!, 0);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Dừng và tiêu diệt (kill) tiến trình server của Room
   */
  async stopServer(roomId: string): Promise<boolean> {
    const normalizedRoomId = roomId.trim().toUpperCase();
    const child = this.processes.get(normalizedRoomId);

    if (!child) {
      return false;
    }

    const pid = child.pid;
    this.logger.log(`[SERVER-PROCESS] 🛑 Đang tắt tiến trình Unity Server Room [${normalizedRoomId}] (PID: ${pid})...`);

    return new Promise((resolve) => {
      if (!pid) {
        this.processes.delete(normalizedRoomId);
        return resolve(true);
      }

      if (process.platform === 'win32') {
        // Trên Windows: taskkill /pid <pid> /T /F để đóng sạch tiến trình cha lẫn con
        exec(`taskkill /pid ${pid} /T /F`, (err) => {
          if (err) {
            this.logger.warn(`[SERVER-PROCESS] taskkill thông báo: ${err.message}`);
          }
          this.processes.delete(normalizedRoomId);
          resolve(true);
        });
      } else {
        // Trên Linux/Unix: Gửi SIGKILL
        try {
          process.kill(-pid, 'SIGKILL');
        } catch {
          try {
            child.kill('SIGKILL');
          } catch {
            // bỏ qua nếu đã kết thúc
          }
        }
        this.processes.delete(normalizedRoomId);
        resolve(true);
      }
    });
  }

  /**
   * Tự động tắt tất cả các server con khi ứng dụng NestJS shutdown
   */
  async onApplicationShutdown() {
    this.logger.log('[SERVER-PROCESS] 🧹 Ứng dụng đang tắt, tự động dọn dẹp các server game con đang chạy...');
    const roomIds = Array.from(this.processes.keys());
    for (const roomId of roomIds) {
      await this.stopServer(roomId);
    }
  }
}

