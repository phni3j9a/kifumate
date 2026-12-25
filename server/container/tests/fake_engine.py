"""外部プロセス境界とUSI順序のテスト用。探索はしない。"""
import sys

for command in sys.stdin:
    command = command.strip()
    if command == 'usi':
        print('id name INTERNAL_NAME_NOT_FOR_API')
        print('usiok', flush=True)
    elif command == 'isready':
        print('readyok', flush=True)
    elif command.startswith('go ') and '--slow' in sys.argv:
        print('info depth 1 score cp 1 pv 7g7f', flush=True)
    elif command == 'stop':
        print('bestmove 7g7f', flush=True)
    elif command.startswith('go '):
        print('info string INTERNAL_NAME_NOT_FOR_API')
        if '--win' in sys.argv:
            print('info depth 0 score mate 1 pv win')
            print('bestmove win', flush=True)
        elif '--resign' in sys.argv:
            print('bestmove resign', flush=True)
        else:
            print('info depth 4 multipv 1 score cp 123 nodes 50 pv 7g7f 3c3d')
            if '--multipv' in sys.argv:
                print('info depth 3 multipv 2 score cp 80 nodes 40 pv 2g2f 8c8d')
                print('info depth 2 multipv 3 score cp 50 nodes 30 pv 6g6f 8c8d')
            print('bestmove 7g7f', flush=True)
    elif command == 'quit':
        break
