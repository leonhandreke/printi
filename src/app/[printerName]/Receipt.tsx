'use client';

export interface ReceiptState {
  id: string;
  previewSrc: string | null;
  filename: string | null;
  curtainWidth: number;
  wiggling: boolean;
  bwFilter: boolean;
  printed: boolean;
  error: string | null;
}

interface ReceiptProps {
  receipt: ReceiptState;
  onDismiss: () => void;
}

export default function Receipt({ receipt, onDismiss }: ReceiptProps) {
  return (
    <div className={`receiptcontainer ${receipt.wiggling ? 'wiggler' : ''}`}>
      <div className={`receiptpadder ${receipt.printed ? 'printed' : ''}`}>
        <div className="receiptbackground">
          {receipt.error && (
            <p className="receipterror" role="alert">
              {receipt.error} <button onClick={onDismiss}>OK</button>
            </p>
          )}
          <div className="preview">
            {receipt.filename ? (
              <p>{receipt.filename}</p>
            ) : receipt.previewSrc && (
              // eslint-disable-next-line @next/next/no-img-element -- data URL, nothing to optimize
              <img
                className={`previewimg ${receipt.bwFilter ? 'bwfilter' : ''}`}
                src={receipt.previewSrc}
                width="250"
                alt=""
              />
            )}
            <div className="curtain" style={{ width: receipt.curtainWidth + '%' }}></div>
          </div>
        </div>
      </div>
    </div>
  );
}
